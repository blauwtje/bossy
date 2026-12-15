import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './root.mjs';
import { keyOf, stateDir, writeAtomic } from './state-files.mjs';
import { MODEL_FAMILIES } from './usage.mjs';

export const OUTCOMES_LOG = process.env.BOSSY_ROUTE_MEMORY || path.join(os.homedir(), '.claude/agent-memory/orchestrator/outcomes.jsonl');
export const ROUTES_FILE = 'scripts/lib/routes.json';
export const routeTable = (root = ROOT) => JSON.parse(fs.readFileSync(path.join(root, ROUTES_FILE), 'utf8'));
const TABLE = routeTable();
export const LADDER = TABLE.ladder;
export const RISKY_DOMAINS = TABLE.risky;
export const TRAITS = TABLE.traits;
export const POINTS = TABLE.points;
export const RULES = TABLE.rules;
export const KINDS = TABLE.kinds;

export function stepUp(pair) {
  const index = LADDER.indexOf(pair);
  const step = index < 0 ? undefined : LADDER[index + 1];
  if (!step) return null;
  const [model] = pair.split('/');
  const [next] = step.split('/');
  return next === model ? step : (LADDER.includes(`${next}/medium`) ? `${next}/medium` : step);
}

export const stepDown = (pair) => LADDER[LADDER.indexOf(pair) - 1] ?? null;

export const CHECK_KIND = 'Check the finished work';
export const RESEARCH_KINDS = ['Find a file or a fact', 'Read and summarise many files', 'Answer from the web or docs'];
export const agentOfKind = (kind) => (RESEARCH_KINDS.includes(kind) ? 'bossy:researcher' : kind === CHECK_KIND ? 'bossy:checker' : 'bossy:builder');
export const DIAGNOSE_KINDS = ['Diagnose an unknown failure', 'Diagnose at a critical boundary or decide an architecture'];
export const NAMED_KINDS = [...RESEARCH_KINDS, CHECK_KIND, ...DIAGNOSE_KINDS];
export const TASK_OUTCOMES = ['pass', 'model-fail', 'brief-fail', 'env-fail', 'accepted-risk'];

export function repoOf(cwd) {
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const dir = top.status === 0 && top.stdout.trim() ? top.stdout.trim() : cwd;
  try {
    return fs.realpathSync(dir);
  } catch {
    return dir;
  }
}

export function sectionLines(lines, heading) {
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start < 0) return [];
  const section = lines.slice(start + 1);
  const end = section.findIndex((line) => line.startsWith('#'));
  return section.slice(0, end < 0 ? undefined : end);
}

const USER_FLOOR_DAYS = 90;
const OLD_KINDS = new Map([
  ['Answer from the web or docs, or build a clear task', 'Build a task, or write a skill, agent or doc'],
  ['Build a harder or longer task', 'Build a hard script or hook'],
  ['Diagnose an unknown failure or decide an architecture', 'Diagnose at a critical boundary or decide an architecture']
]);

export const kindOf = (kind) => OLD_KINDS.get(kind) ?? kind;
export const familyOf = (model) => MODEL_FAMILIES.find((family) => new RegExp(`\\b${family}\\b`).test(String(model ?? '')));

export const routeDomains = () => TABLE.domains;

export function routeDefaults() {
  const { kinds } = routeTable();
  if (kinds.length === 0) throw new Error(`${ROUTES_FILE} has no kinds`);
  return new Map(kinds.map(({ kind, start }) => [kind, start]));
}

function userFloorPair(model, effort) {
  const efforts = LADDER.filter((pair) => pair.startsWith(`${model}/`));
  const pair = efforts.find((candidate) => candidate === `${model}/${effort}`) ?? (model === 'opus' ? 'opus/medium' : efforts[0]);
  return pair ? [pair] : [];
}

export function liveUserFloors(entries, kind, domain) {
  const oldest = new Date(Date.now() - USER_FLOOR_DAYS * 86400000).toISOString().slice(0, 10);
  return entries
    .filter((entry) => entry.outcome === 'user-floor' && typeof entry.date === 'string' && entry.date >= oldest && kindOf(entry.kind) === kind && entry.domain === domain)
    .flatMap((entry) => userFloorPair(familyOf(entry.model), entry.effort));
}

export function writeLastPick({ kind, domain, judgment }) {
  writeAtomic(path.join(stateDir(), `route-last-pick-${keyOf(process.cwd())}.json`), JSON.stringify({ kind, domain, judgment }));
}
