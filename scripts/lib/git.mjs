import { execFileSync, spawnSync } from 'node:child_process';

const MAX_BUFFER = 256 * 1024 * 1024;

export function gitResult(root, args) {
  return spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER });
}

export function gitText(root, args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
