import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { sessionStateFile, writeAtomic } from './state-files.mjs';

const KEPT_ENTRIES = 8;
const MAX_BUFFER = 256 * 1024 * 1024;

const git = (root, env, args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env, maxBuffer: MAX_BUFFER, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

export function worktreeTree(root) {
  const index = path.resolve(root, git(root, process.env, ['rev-parse', '--git-path', 'index']));
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bossy-index-'));
  try {
    const copy = path.join(scratch, 'index');
    if (fs.existsSync(index)) fs.copyFileSync(index, copy);
    const env = { ...process.env, GIT_INDEX_FILE: copy };
    git(root, env, ['add', '-A']);
    return git(root, env, ['write-tree']);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

const stateFile = (sessionId, agentId) => sessionStateFile('proof-tree', sessionId + '\n' + (agentId ?? ''));

function readEntries(sessionId, agentId) {
  try {
    const entries = JSON.parse(fs.readFileSync(stateFile(sessionId, agentId), 'utf8'));
    return entries !== null && typeof entries === 'object' && !Array.isArray(entries) ? entries : {};
  } catch {
    return {};
  }
}

export function saveProofTree({ sessionId, agentId, toolUseId, root, tree }) {
  const kept = Object.entries(readEntries(sessionId, agentId)).filter(([id]) => id !== toolUseId).slice(1 - KEPT_ENTRIES);
  writeAtomic(stateFile(sessionId, agentId), JSON.stringify(Object.fromEntries([...kept, [toolUseId, { root, tree }]])));
}

export const readProofTree = ({ sessionId, agentId, toolUseId }) => readEntries(sessionId, agentId)[toolUseId];
