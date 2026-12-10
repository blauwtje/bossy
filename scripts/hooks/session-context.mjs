import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { runHook } from '../lib/hook-io.mjs';
import { isProofCall } from '../lib/proof-command.mjs';
import { fitLines, repoMap } from '../lib/repo-map.mjs';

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
  const dir = path.join(os.tmpdir(), 'bossy');
  const key = crypto.createHash('sha1').update(root).digest('hex').slice(0, 12);
  const file = path.join(dir, 'repo-map-' + key + '-' + head + '.txt');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  const map = repoMap(root);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file + '.' + process.pid, map);
  fs.renameSync(file + '.' + process.pid, file);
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

runHook((event) => {
  if (process.env.BOSSY_REPO_MAP === '0' || !MAP_SOURCES.has(event.source) || typeof event.cwd !== 'string') return null;
  const root = gitLine(event.cwd, ['rev-parse', '--show-toplevel']);
  const head = root && gitLine(root, ['rev-parse', '--verify', '-q', 'HEAD']);
  if (!head) return null;
  const parts = [cachedMap(root, head)];
  if (event.source === 'compact') parts.push(recall(root, event.transcript_path));
  const context = parts.filter(Boolean).join('\n\n');
  return context ? { json: { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } } } : null;
});
