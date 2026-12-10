import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { runHook } from '../lib/hook-io.mjs';
import { isProofCall } from '../lib/proof-command.mjs';
import { fitLines, repoMap } from '../lib/repo-map.mjs';
import { markFindingShown, unreadFinding } from '../lib/session-audit.mjs';
import { keyOf, sessionStateFile, stateDir, writeAtomic } from '../lib/state-files.mjs';

const MAP_SOURCES = new Set(['startup', 'clear', 'compact']);
const SHELL_TOOLS = new Set(['Bash', 'REPL']);
const RECALL_LIMIT = 1000;
const RECALL_HEADER = 'After compaction:';
const PROOF_COMMAND_LIMIT = 120;

function gitLine(cwd, args) {
  try {
    return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

function cachedMap(root, head) {
  const file = path.join(stateDir(), 'repo-map-' + keyOf(root) + '-' + head + '.txt');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  const map = repoMap(root);
  writeAtomic(file, map);
  return map;
}

function lastProof(transcriptPath) {
  const calls = new Map();
  let proof = null;
  const lines = typeof transcriptPath === 'string' && fs.existsSync(transcriptPath) ? fs.readFileSync(transcriptPath, 'utf8').split(/\r?\n/) : [];
  for (const line of lines) {
    let content;
    try {
      content = JSON.parse(line)?.message?.content;
    } catch {
      continue;
    }
    for (const block of Array.isArray(content) ? content : []) {
      if (block?.type === 'tool_use' && SHELL_TOOLS.has(block.name)) calls.set(block.id, { command: String(block.input?.command ?? block.input?.code ?? ''), isBash: block.name === 'Bash', isBackground: block.input?.run_in_background === true });
      const call = block?.type === 'tool_result' ? calls.get(block.tool_use_id) : undefined;
      if (call && isProofCall(call)) proof = { command: call.command, isPassed: block.is_error !== true };
    }
  }
  return proof;
}

function proofLine(transcriptPath) {
  const proof = lastProof(transcriptPath);
  if (proof === null) return 'Last proof: none in this session.';
  const command = proof.command.split(/\r?\n/)[0].slice(0, PROOF_COMMAND_LIMIT);
  return 'Last proof: ' + command + (proof.isPassed ? ' passed.' : ' failed.');
}

function recall(root, transcriptPath) {
  const proof = proofLine(transcriptPath);
  const stat = gitLine(root, ['diff', '--stat', 'HEAD']);
  const changes = stat ? ['Uncommitted changes (git diff --stat HEAD):', ...stat.split('\n')] : ['No uncommitted changes.'];
  const budget = RECALL_LIMIT - RECALL_HEADER.length - proof.length - 2;
  return [RECALL_HEADER, ...fitLines(changes, budget), proof].join('\n');
}

const FRESH_SOURCES = new Set(['clear', 'compact']);

function repoContext(event) {
  if (process.env.BOSSY_REPO_MAP === '0' || !MAP_SOURCES.has(event.source) || typeof event.cwd !== 'string') return {};
  const root = gitLine(event.cwd, ['rev-parse', '--show-toplevel']);
  const head = root && gitLine(root, ['rev-parse', '--verify', '-q', 'HEAD']);
  if (!head) return {};
  const parts = [cachedMap(root, head)];
  if (event.source === 'compact') parts.push(recall(root, event.transcript_path));
  const context = parts.filter(Boolean).join('\n\n');
  return context ? { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } } : {};
}

function auditNotice() {
  const finding = process.env.BOSSY_AUDIT === '0' ? undefined : unreadFinding();
  if (finding === undefined) return {};
  try {
    markFindingShown(finding);
    return { systemMessage: finding.message };
  } catch {
    return {};
  }
}

runHook((event) => {
  if (FRESH_SOURCES.has(event.source) && typeof event.session_id === 'string') fs.rmSync(sessionStateFile('loop-guard', event.session_id), { force: true });
  const context = repoContext(event);
  const output = { ...auditNotice(), ...context };
  return Object.keys(output).length > 0 ? { json: output } : null;
});
