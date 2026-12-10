import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { runHook } from '../lib/hook-io.mjs';

const EDIT_TOOLS = new Set(['Edit', 'Write', 'NotebookEdit']);
const SHELL_TOOLS = new Set(['Bash', 'REPL']);
const DELEGATE_MARKER = 'route work only to bossy:builder';
const ORCHESTRATOR_AGENT = 'bossy:orchestrator';
const BUILDER_AGENT = 'bossy:builder';
const WINDOW_CUSHION_MS = 1000;
const NON_EDITING_COMMAND = /^(git|cd|ls|cat|head|tail|wc|rg|grep|find|sed -n|pwd|echo|which)(\s|$)/;
const SHELL_SEPARATOR = /&&|\|\||;|\||\r?\n/;
const SCRIPT_SEPARATOR = /&&|\|\||;|\||\r?\n|[`'"]|\$\(/;
const REDIRECT = />(?!&|\s*\/dev\/null)/;
const RUNNER_PREFIX = String.raw`(?:\w+=\S*\s+)*(?:(?:npx|bunx|pnpm exec|pnpm dlx|yarn|uv run|poetry run|bundle exec|time)\s+)?`;
const PROOF_RUNNER = String.raw`(?:node\b[^\n]*?(?:\s--test\b|run-proof\.mjs|verify\.mjs)|(?:npm|pnpm|yarn|bun)(?: run)? (?:test|check|build|typecheck|lint|verify)\b|(?:vitest|jest|mocha|pytest|tsc|rspec|phpunit)\b|playwright test\b|go (?:test|build|vet)\b|cargo (?:test|build|check|clippy)\b|make (?:test|check)\b|python3? -m (?:pytest|unittest)\b|deno test\b|dotnet (?:test|build)\b|mvn\b|(?:\.\/)?gradlew?\b)`;
const PROOF_COMMAND = new RegExp(`^${RUNNER_PREFIX}${PROOF_RUNNER}`);

const isCodeFile = (file) => !file.toLowerCase().endsWith('.md');
const segmentsOf = (command, separator) => command.split(separator).map((segment) => segment.trim());
const isNonEditing = (command) => segmentsOf(command, SHELL_SEPARATOR).every((segment) => NON_EDITING_COMMAND.test(segment) && !REDIRECT.test(segment));
const isProof = (call) => segmentsOf(call.command, call.isBash ? SHELL_SEPARATOR : SCRIPT_SEPARATOR).some((segment) => PROOF_COMMAND.test(segment));
const isWithin = (ms, window) => ms >= window.fromMs - WINDOW_CUSHION_MS && ms <= window.toMs + WINDOW_CUSHION_MS;

function isBossyBlock(block, entryType) {
  if (entryType === 'user' && block?.type === 'text' && typeof block.text === 'string') return block.text.includes(DELEGATE_MARKER);
  if (block?.type !== 'tool_use') return false;
  if (block.name === 'Skill') return String(block.input?.skill ?? '').startsWith('bossy:');
  return block.name === 'Agent' && String(block.input?.subagent_type ?? '').startsWith('bossy:');
}

function readToolUse(block, at, trace) {
  const input = block.input ?? {};
  if (EDIT_TOOLS.has(block.name)) {
    const file = input.file_path ?? input.notebook_path;
    if (typeof file === 'string' && file) trace.edits.push({ file, seq: at.seq });
    return;
  }
  if (!SHELL_TOOLS.has(block.name)) return;
  const command = String(input.command ?? input.code ?? '');
  trace.calls.set(block.id, { command, isBash: block.name === 'Bash', isBackground: input.run_in_background === true, at });
}

function readToolResult(block, at, trace) {
  const call = trace.calls.get(block.tool_use_id);
  if (!call) return;
  if (block.is_error !== true && !call.isBackground && isProof(call)) trace.proofSeqs.push(at.seq);
  if (call.isBash && isNonEditing(call.command)) return;
  if (call.at.ms !== null && at.ms !== null) trace.windows.push({ seq: call.at.seq, fromMs: call.at.ms, toMs: at.ms });
}

function readEntry(entry, seq, trace) {
  const parsedMs = Date.parse(entry?.timestamp ?? '');
  const at = { seq, ms: Number.isFinite(parsedMs) ? parsedMs : null };
  trace.startMs ??= at.ms;
  const content = entry?.message?.content;
  if (entry?.type === 'user' && typeof content === 'string' && content.includes(DELEGATE_MARKER)) trace.isBossy = true;
  if (!Array.isArray(content)) return;
  for (const block of content) {
    if (isBossyBlock(block, entry.type)) trace.isBossy = true;
    if (block?.type === 'tool_use') readToolUse(block, at, trace);
    if (block?.type === 'tool_result') readToolResult(block, at, trace);
  }
}

function parseTranscript(file) {
  const trace = { isBossy: false, startMs: null, calls: new Map(), edits: [], proofSeqs: [], windows: [] };
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, seq) => {
    if (!line) return;
    try {
      readEntry(JSON.parse(line), seq, trace);
    } catch {}
  });
  return trace;
}

function gitText(cwd, args) {
  try {
    return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}

const gitTopLevel = (dir) => gitText(dir, ['rev-parse', '--show-toplevel']).trim();

function dirtyFiles(root) {
  const tokens = gitText(root, ['status', '--porcelain', '--untracked-files=all', '-z']).split('\0').filter(Boolean);
  const files = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const status = tokens[i].slice(0, 2);
    files.push({ relPath: tokens[i].slice(3), isDeleted: status.includes('D') });
    if (status.includes('R') || status.includes('C')) i += 1;
  }
  return files;
}

function committedFiles(root, sinceMs) {
  const names = gitText(root, ['log', `--since=${new Date(sinceMs).toISOString()}`, '--name-only', '--format=']);
  return names.split(/\r?\n/).filter(Boolean).map((relPath) => ({ relPath, isDeleted: false }));
}

function changedAtMs(root, { relPath, isDeleted }) {
  const full = path.join(root, relPath);
  if (fs.existsSync(full)) {
    const stat = fs.statSync(full);
    return stat.isFile() ? stat.mtimeMs : null;
  }
  if (!isDeleted) return null;
  return fs.statSync(fs.existsSync(path.dirname(full)) ? path.dirname(full) : root).mtimeMs;
}

function shellChanges(root, trace) {
  const committed = trace.startMs === null ? [] : committedFiles(root, trace.startMs);
  const seen = new Set();
  return [...dirtyFiles(root), ...committed].flatMap((item) => {
    if (seen.has(item.relPath) || !isCodeFile(item.relPath)) return [];
    seen.add(item.relPath);
    const ms = changedAtMs(root, item);
    const window = ms === null ? undefined : trace.windows.findLast((candidate) => isWithin(ms, candidate));
    return window ? [{ file: item.relPath, seq: window.seq }] : [];
  });
}

function repoPlace(dir) {
  const [root = '', prefix = ''] = gitText(dir, ['rev-parse', '--show-toplevel', '--show-prefix']).split(/\r?\n/);
  return { root, prefix };
}

function editChanges(cwd, trace) {
  const places = new Map();
  return trace.edits.flatMap(({ file, seq }) => {
    const full = path.resolve(cwd, file);
    const dir = path.dirname(full);
    if (!places.has(dir)) places.set(dir, repoPlace(dir));
    const { root, prefix } = places.get(dir);
    return root && isCodeFile(full) ? [{ file: prefix + path.basename(full), seq, root }] : [];
  });
}

function transcriptPathOf(event) {
  if (event.hook_event_name === 'SubagentStop') return event.agent_type === BUILDER_AGENT ? event.agent_transcript_path : null;
  return event.transcript_path;
}

function isChecked(event, trace) {
  return process.env.BOSSY_ALWAYS_ON !== '0' || trace.isBossy || [ORCHESTRATOR_AGENT, BUILDER_AGENT].includes(event.agent_type);
}

function latestUnprovenChange(event, transcriptPath) {
  const trace = parseTranscript(transcriptPath);
  if (!isChecked(event, trace)) return null;
  const edits = editChanges(event.cwd, trace);
  const roots = new Set([gitTopLevel(event.cwd), ...edits.map((edit) => edit.root)].filter(Boolean));
  const changes = [...edits, ...[...roots].flatMap((root) => shellChanges(root, trace))];
  const lastProofSeq = trace.proofSeqs.at(-1) ?? -1;
  return changes.filter((change) => change.seq > lastProofSeq).sort((a, b) => b.seq - a.seq)[0] ?? null;
}

runHook((event) => {
  const transcriptPath = transcriptPathOf(event);
  if (event.stop_hook_active === true || typeof event.cwd !== 'string') return null;
  if (typeof transcriptPath !== 'string' || !transcriptPath || !fs.existsSync(transcriptPath)) return null;
  const change = latestUnprovenChange(event, transcriptPath);
  if (change === null) return null;
  return {
    exitCode: 2,
    stderr: `stop-proof: ${change.file} changed after the last passing test, check or build run.\nRun the task's proof or test command now and read its output before reporting.\n`
  };
});
