import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { readJsonLines } from './json-lines.mjs';
import { appendLine, keyOf, sessionStateFile, stateDir, withLock, writeAtomic } from './state-files.mjs';

const LAUNCHES_KEPT = 20;
const ROUTES_KEPT = 50;
const ROUTE_MAX_AGE_MS = 30 * 60000;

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

const routesFile = (cwd) => checkoutFile('route-recent', cwd);
const launchesFile = (sessionId) => sessionStateFile('route-launches', String(sessionId ?? ''));

function isFresh(route) {
  const age = Date.now() - Date.parse(route?.at);
  return age >= 0 && age <= ROUTE_MAX_AGE_MS;
}

export function recentRoutes(cwd) {
  const routes = readState(routesFile, cwd);
  return Array.isArray(routes) ? routes.filter(isFresh) : [];
}

function changeRoutes(cwd, change) {
  const file = routesFile(cwd);
  withLock(file, () => writeAtomic(file, JSON.stringify(change(recentRoutes(cwd)).slice(-ROUTES_KEPT))));
}

export const addRoute = (cwd, { kind, domain, judgment, model, effort, rule }) =>
  changeRoutes(cwd, (routes) => [...routes, { at: new Date().toISOString(), kind, domain, judgment, model, effort, rule, isLaunched: false }]);

export function claimRoute(cwd, fitting) {
  let claimed;
  changeRoutes(cwd, (routes) => {
    const open = fitting(routes).filter((route) => !route.isLaunched);
    claimed = open[0];
    const isAmbiguous = open.some((route) => route.kind !== claimed.kind || route.domain !== claimed.domain);
    return routes.map((route) => (open.includes(route) ? { ...route, isLaunched: route === claimed, isAmbiguous: isAmbiguous || route.isAmbiguous } : route));
  });
  return claimed !== undefined;
}

export const closeHaikuRoutes = (cwd) => changeRoutes(cwd, (routes) => routes.map((route) => (route.model === 'haiku' ? { ...route, isLaunched: true } : route)));

export function launchesOf(sessionId) {
  const launches = readState(launchesFile, sessionId);
  return Array.isArray(launches) ? launches : [];
}

export function recordLaunch(sessionId, launch) {
  const file = launchesFile(sessionId);
  withLock(file, () => writeAtomic(file, JSON.stringify([...launchesOf(sessionId), launch].slice(-LAUNCHES_KEPT))));
}
