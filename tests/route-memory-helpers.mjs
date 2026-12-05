import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

export const BUILD = 'Build a task, or write a skill, agent or doc';
const DAY = 86400000;

export const newLog = () => path.join(tempDir('route-memory-'), 'nested', 'outcomes.jsonl');
export const isoDay = (daysAgo) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);

export function scriptRunner(script) {
  return (log, ...args) => spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, script), ...args], { encoding: 'utf8', env: { ...process.env, BOSSY_ROUTE_MEMORY: log } });
}
