import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { readJsonLines } from './json-lines.mjs';
import { appendLine, keyOf, sessionStateFile, stateDir, withLock, writeAtomic } from './state-files.mjs';

const LAUNCHES_KEPT = 20;

export const OUTCOMES_LOG = process.env.BOSSY_ROUTE_MEMORY || path.join(os.homedir(), '.claude/agent-memory/orchestrator/outcomes.jsonl');
export const USER_FLOOR_DAYS = 90;

export const readOutcomes = () => readJsonLines(OUTCOMES_LOG);
export const appendOutcome = (entry) => appendLine(OUTCOMES_LOG, JSON.stringify(entry));

export function isLiveUserFloor(entry) {
  const oldest = new Date(Date.now() - USER_FLOOR_DAYS * 86400000).toISOString().slice(0, 10);
  return entry.outcome === 'user-floor' && typeof entry.date === 'string' && entry.date >= oldest;
}

export const workNameOf = (description) => String(description ?? '').toLowerCase().match(/[\p{L}\d][\p{L}\d-]*/u)?.[0] ?? '';

function readState(locate, key) {
  try {
    return JSON.parse(fs.readFileSync(locate(key), 'utf8'));
  } catch {
    return null;
  }
}

function checkoutFile(name, cwd) {
  let checkout = cwd;
  try {
    checkout = fs.realpathSync(cwd);
  } catch {}
  return path.join(stateDir(), name + '-' + keyOf(checkout) + '.json');
}

const pickFile = (cwd) => checkoutFile('route-last-pick', cwd);
const routeFile = (cwd) => checkoutFile('route-last-route', cwd);
const launchesFile = (sessionId) => sessionStateFile('route-launches', String(sessionId ?? ''));

export const lastPick = (cwd) => readState(pickFile, cwd);
export const writeLastPick = (cwd, { kind, domain, judgment }) => writeAtomic(pickFile(cwd), JSON.stringify({ kind, domain, judgment }));

export const lastRoute = (cwd) => readState(routeFile, cwd);
export const writeLastRoute = (cwd, { model, effort, rule }) => writeAtomic(routeFile(cwd), JSON.stringify({ model, effort, rule, at: new Date().toISOString() }));
export const clearLastRoute = (cwd) => fs.rmSync(routeFile(cwd), { force: true });

export function launchesOf(sessionId) {
  const launches = readState(launchesFile, sessionId);
  return Array.isArray(launches) ? launches : [];
}

export function recordLaunch(sessionId, launch) {
  const file = launchesFile(sessionId);
  withLock(file, () => writeAtomic(file, JSON.stringify([...launchesOf(sessionId), launch].slice(-LAUNCHES_KEPT))));
}
