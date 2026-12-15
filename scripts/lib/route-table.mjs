import fs from 'node:fs';
import path from 'node:path';
import { familyOf } from './models.mjs';
import { ROOT } from './root.mjs';
import { isLiveUserFloor } from './route-state.mjs';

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

export const JUDGMENT_FLOOR = 'opus/medium';
const BUILD_KIND = 'Build a task, or write a skill, agent or doc';
const HARD_BUILD_KIND = 'Build a hard script or hook';
export const CHECK_KIND = 'Check the finished work';
export const RESEARCH_KINDS = ['Find a file or a fact', 'Read and summarise many files', 'Answer from the web or docs'];
export const agentOfKind = (kind) => (RESEARCH_KINDS.includes(kind) ? 'bossy:researcher' : kind === CHECK_KIND ? 'bossy:checker' : 'bossy:builder');
export const DIAGNOSE_KINDS = ['Diagnose an unknown failure', 'Diagnose at a critical boundary or decide an architecture'];
export const ROUTED_KINDS = [BUILD_KIND, HARD_BUILD_KIND, ...DIAGNOSE_KINDS];
export const NAMED_KINDS = [...RESEARCH_KINDS, CHECK_KIND, ...DIAGNOSE_KINDS];
export const TASK_OUTCOMES = ['pass', 'model-fail', 'brief-fail', 'env-fail', 'accepted-risk'];

export function sectionLines(lines, heading) {
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start < 0) return [];
  const section = lines.slice(start + 1);
  const end = section.findIndex((line) => line.startsWith('#'));
  return section.slice(0, end < 0 ? undefined : end);
}

const OLD_KINDS = new Map([
  ['Answer from the web or docs, or build a clear task', BUILD_KIND],
  ['Build a harder or longer task', HARD_BUILD_KIND],
  ['Diagnose an unknown failure or decide an architecture', 'Diagnose at a critical boundary or decide an architecture']
]);

export const kindOf = (kind) => OLD_KINDS.get(kind) ?? kind;

export const routeDomains = () => TABLE.domains;

export function routeDefaults() {
  const { kinds } = routeTable();
  if (kinds.length === 0) throw new Error(`${ROUTES_FILE} has no kinds`);
  return new Map(kinds.map(({ kind, start }) => [kind, start]));
}

function userFloorPair(model, effort) {
  const efforts = LADDER.filter((pair) => pair.startsWith(`${model}/`));
  const pair = efforts.find((candidate) => candidate === `${model}/${effort}`) ?? (model === 'opus' ? JUDGMENT_FLOOR : efforts[0]);
  return pair ? [pair] : [];
}

export function liveUserFloors(entries, kind, domain) {
  return entries
    .filter((entry) => isLiveUserFloor(entry) && kindOf(entry.kind) === kind && entry.domain === domain)
    .flatMap((entry) => userFloorPair(familyOf(entry.model), entry.effort));
}
