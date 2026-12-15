import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';

export const MAX_BUFFER = 256 * 1024 * 1024;

export function gitResult(root, args) {
  return spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER });
}

function gitOutput(root, args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER, stdio: ['ignore', 'pipe', 'pipe'] });
}

export const gitText = (root, args) => gitOutput(root, args).trim();
export const gitRecords = (root, args) => gitOutput(root, args).split('\0').filter(Boolean);

export function repoOf(cwd) {
  const top = gitResult(cwd, ['rev-parse', '--show-toplevel']);
  const dir = top.status === 0 && top.stdout.trim() ? top.stdout.trim() : cwd;
  try {
    return fs.realpathSync(dir);
  } catch {
    return dir;
  }
}
