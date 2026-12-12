import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { runHook } from '../lib/hook-io.mjs';
import { isProofCall, unquotedShellSegments } from '../lib/proof-command.mjs';
import { readProofTree } from '../lib/proof-tree.mjs';
import { recordTelemetry } from '../lib/telemetry.mjs';

const EDIT_TOOLS = new Set(['Edit', 'Write', 'NotebookEdit']);
const SHELL_TOOLS = new Set(['Bash', 'REPL']);
const DELEGATE_MARKER = 'route work only to bossy:builder';
const ORCHESTRATOR_AGENT = 'bossy:orchestrator';
const BUILDER_AGENT = 'bossy:builder';
const WINDOW_CUSHION_MS = 1000;
const MAX_GIT_OUTPUT_BYTES = 256 * 1024 * 1024;
const NON_EDITING_COMMAND = /^(git|cd|ls|cat|head|tail|wc|rg|grep|find|sed -n|pwd|echo|which)(\s|$)/;
const REDIRECT = />(?!&|\s*\/dev\/null)/;
const BOM = String.fromCharCode(0xfeff);
const TOOL_USE = /"type"\s*:\s*"tool_use"/;
const TOOL_USE_ID = /"tool_use_id"\s*:\s*("(?:[^"\\]|\\.)*")/g;
const LOCAL_COMMIT = /^(?:commit|cherry-pick|revert|am)\b|\((?:pick|reword|edit|squash|fixup|continue)\)/;
const IDENTITY_NOTE = 'stop-proof: the reflog could not be read, so only the committer tells local commits from pulled ones; a pull or merge of your own commits can still be blamed here.\n';

const isCodeFile = (file) => !file.toLowerCase().endsWith('.md');
const RUN_PROOF = path.resolve(import.meta.dirname, '../run-proof.mjs');
const isNonEditing = (command) => unquotedShellSegments(command).every((segment) => NON_EDITING_COMMAND.test(segment) && !REDIRECT.test(segment));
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
  if (block.is_error !== true && isProofCall(call)) trace.proofs.push({ seq: at.seq, toolUseId: block.tool_use_id });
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

function namesShellCall(line, trace) {
  for (const match of line.matchAll(TOOL_USE_ID)) {
    try {
      if (trace.calls.has(JSON.parse(match[1]))) return true;
    } catch {}
  }
  return false;
}

const mayChangeTrace = (line, trace) => trace.startMs === null || line.includes(DELEGATE_MARKER) || TOOL_USE.test(line) || namesShellCall(line, trace);

function parseTranscript(text) {
  const trace = { isBossy: false, startMs: null, calls: new Map(), edits: [], proofs: [], windows: [] };
  (text.startsWith(BOM) ? text.slice(1) : text).split(/\r?\n/).forEach((line, seq) => {
    if (!line || !mayChangeTrace(line, trace)) return;
    try {
      readEntry(JSON.parse(line), seq, trace);
    } catch {}
  });
  return trace;
}

function gitText(cwd, args) {
  try {
    return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', maxBuffer: MAX_GIT_OUTPUT_BYTES, stdio: ['ignore', 'pipe', 'ignore'] });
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

function localCommitTest(root) {
  const reflog = gitText(root, ['reflog', 'show', '--all', '--format=%H %gs']).split('\n').filter(Boolean);
  if (reflog.length > 0) {
    const local = new Set(reflog.map((line) => line.split(' ')).filter(([, ...subject]) => LOCAL_COMMIT.test(subject.join(' '))).map(([hash]) => hash));
    return { isByIdentity: false, isLocal: ({ hash }) => local.has(hash) };
  }
  const localEmail = gitText(root, ['var', 'GIT_COMMITTER_IDENT']).match(/<([^>]*)>/)?.[1];
  return { isByIdentity: true, isLocal: ({ committerEmail }) => localEmail === undefined || committerEmail === localEmail };
}

function committedFiles(root, sinceMs) {
  const log = gitText(root, ['log', `--since=${new Date(sinceMs).toISOString()}`, '--name-only', '--format=%x00%H %ce']);
  const commits = log.split('\0').filter(Boolean).map((entry) => {
    const [header, ...names] = entry.split(/\r?\n/);
    const [hash, committerEmail] = header.split(' ');
    return { hash, committerEmail, names: names.filter(Boolean) };
  });
  if (commits.length === 0) return [];
  const { isByIdentity, isLocal } = localCommitTest(root);
  return commits.filter(isLocal).flatMap(({ names }) => names.map((relPath) => ({ relPath, isDeleted: false, isByIdentity })));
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
    return window ? [{ file: item.relPath, seq: window.seq, root, isByIdentity: item.isByIdentity === true }] : [];
  });
}

function startCommit(root, startMs) {
  return startMs === null ? '' : gitText(root, ['rev-list', '-1', `--before=${new Date(startMs).toISOString()}`, 'HEAD']).trim();
}

function baselineOf(event, trace) {
  const lastProof = trace.proofs.at(-1);
  const stored = typeof event.session_id === 'string' && lastProof ? readProofTree({ sessionId: event.session_id, agentId: event.agent_id, toolUseId: lastProof.toolUseId }) : undefined;
  const baselines = new Map();
  return (root) => {
    if (!baselines.has(root)) baselines.set(root, stored?.root === root ? stored.tree : startCommit(root, trace.startMs));
    return baselines.get(root);
  };
}

function fileBlob(root, file) {
  const full = path.join(root, file);
  return fs.existsSync(full) && fs.statSync(full).isFile() ? gitText(root, ['hash-object', '--', file]).trim() : '';
}

function hasBaselineContent(baselineFor, { root, file }) {
  const baseline = baselineFor(root);
  if (baseline === '') return false;
  const baseBlob = gitText(root, ['rev-parse', '--verify', '--quiet', `${baseline}:${file}`]).trim();
  return baseBlob === fileBlob(root, file);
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

function latestUnprovenChange(event, text) {
  const trace = parseTranscript(text);
  if (!isChecked(event, trace)) return null;
  const lastProofSeq = trace.proofs.at(-1)?.seq ?? -1;
  const isAfterProof = ({ seq }) => seq > lastProofSeq;
  if (!trace.edits.some(isAfterProof) && !trace.windows.some(isAfterProof)) return null;
  const edits = editChanges(event.cwd, trace);
  const roots = new Set([gitTopLevel(event.cwd), ...edits.map((edit) => edit.root)].filter(Boolean));
  const changes = [...edits, ...[...roots].flatMap((root) => shellChanges(root, trace))];
  const baseline = baselineOf(event, trace);
  const change = changes.filter(isAfterProof).filter((candidate) => !hasBaselineContent(baseline, candidate)).sort((a, b) => b.seq - a.seq)[0];
  return change === undefined ? null : { ...change, lastProofSeq };
}

function readBossyAgent(event) {
  if (event.hook_event_name !== 'SubagentStop' || !String(event.agent_type ?? '').startsWith('bossy:') || typeof event.agent_transcript_path !== 'string') return null;
  try {
    return fs.readFileSync(event.agent_transcript_path, 'utf8');
  } catch {
    return null;
  }
}

function proofBlock(event, agentText) {
  const transcriptPath = transcriptPathOf(event);
  if (event.stop_hook_active === true || typeof event.cwd !== 'string') return null;
  if (typeof transcriptPath !== 'string' || !transcriptPath || !fs.existsSync(transcriptPath)) return null;
  const change = latestUnprovenChange(event, agentText ?? fs.readFileSync(transcriptPath, 'utf8'));
  if (change === null) return null;
  return {
    exitCode: 2,
    fingerprint: `${change.lastProofSeq}:${change.root}:${fileBlob(change.root, change.file) || 'deleted'}`,
    stderr: `stop-proof: ${change.file} changed after the last passing test, check or build run.\nRun the task's proof or test command now and read its output before reporting.\nThen reply with only the proof result and any correction; do not repeat your earlier report.\nIf this hook does not count your check, run it as node "${RUN_PROOF}" -- <command>.\n${change.isByIdentity ? IDENTITY_NOTE : ''}`
  };
}

runHook((event) => {
  const agentText = readBossyAgent(event);
  const block = proofBlock(event, agentText);
  if (block === null && agentText !== null) {
    try {
      recordTelemetry(event.agent_type, agentText);
    } catch {}
  }
  return block;
});
