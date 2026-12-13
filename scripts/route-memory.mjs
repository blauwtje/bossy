import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from './lib/root.mjs';
import { CHECK_KIND, DIAGNOSE_KINDS, RESEARCH_KINDS, ROUTES_FILE, routeRows, sectionLines } from './lib/route-table.mjs';
import { appendLine, keyOf, stateDir, writeAtomic } from './lib/state-files.mjs';
import { contextSize, MODEL_FAMILIES, readUsage, usageCost } from './lib/usage.mjs';

const LOG = process.env.BOSSY_ROUTE_MEMORY || path.join(os.homedir(), '.claude/agent-memory/orchestrator/outcomes.jsonl');
const ORCHESTRATOR = path.join(ROOT, 'agents/orchestrator.md');
const LADDER = ['haiku/low', 'haiku/medium', 'haiku/high', 'sonnet/medium', 'sonnet/high', 'opus/medium', 'opus/high', 'opus/xhigh'];
const CHOICES = {
  band: ['0', '1', '2', '3'],
  model: MODEL_FAMILIES,
  effort: ['low', 'medium', 'high', 'xhigh', 'max'],
  outcome: ['pass', 'model-fail', 'brief-fail', 'env-fail', 'accepted-risk']
};
const TRAITS = { judgment: ['yes', 'no'], proof: ['full', 'partial', 'none'] };
const RECORDED = ['kind', 'domain', 'band', 'model', 'effort', 'outcome'];
const OLD_KINDS = new Map([
  ['Answer from the web or docs, or build a clear task', 'Build a task, or write a skill, agent or doc'],
  ['Build a harder or longer task', 'Build a hard script or hook'],
  ['Diagnose an unknown failure or decide an architecture', 'Diagnose at a critical boundary or decide an architecture']
]);
const [DIAGNOSE_KIND, CRITICAL_KIND] = DIAGNOSE_KINDS;
const JUDGMENT_KINDS = [CHECK_KIND, CRITICAL_KIND, 'Find security vulnerabilities'];
const KIND_TRAITS = new Map([[DIAGNOSE_KIND, { judgment: 'no', proof: 'full' }], ...RESEARCH_KINDS.map((kind) => [kind, { judgment: 'no' }])]);
const JUDGMENT_FLOOR = 'opus/medium';
const BUILD_FLOOR = 'sonnet/medium';
const BUILD_KIND = 'Build a task, or write a skill, agent or doc';
const SMALL_BANDS = [0, 1];
const USER_FLOOR_OUTCOME = 'user-floor';
const LEVELS = [['kind', 'domain', 'band'], ['kind', 'band'], ['kind']];
const COSTLY_DOMAINS = new Set(['security', 'data']);
const MIN_SAMPLES = 2;
const SPLIT_TOKENS = { haiku: 80000, default: 100000 };
const splitLimit = (pair) => SPLIT_TOKENS[pair.split('/')[0]] ?? SPLIT_TOKENS.default;
const SPLIT_TURN_SHARE = 0.8;

const orchestratorLines = () => fs.readFileSync(ORCHESTRATOR, 'utf8').split(/\r?\n/);
const routeSection = () => sectionLines(orchestratorLines(), '## Route').join('\n');

function routeDomains() {
  const sentence = routeSection().match(/Its domain is one of ([^.]+?), listed from/);
  if (!sentence) throw new Error(`${ORCHESTRATOR} has no "Its domain is one of" sentence under ## Route`);
  return sentence[1].split(/,? or |, /);
}

function routeDefaults() {
  const rows = routeRows();
  if (rows.length === 0) throw new Error(`${ROUTES_FILE} has no rows`);
  return new Map(rows.map(([kind, model, effort]) => [kind, `${model}/${effort}`]));
}

function agentMaxTurns(kind) {
  const fileName = RESEARCH_KINDS.includes(kind) ? 'researcher.md' : (kind === CHECK_KIND ? 'checker.md' : 'builder.md');
  const agentPath = path.join(ROOT, 'agents', fileName);
  const limit = fs.readFileSync(agentPath, 'utf8').split(/^---[ \t]*\r?$/m)[1]?.match(/^maxTurns:[ \t]*(\d+)[ \t]*\r?$/m)?.[1];
  if (!limit) throw new Error(`${agentPath} has no maxTurns in its frontmatter`);
  return Number(limit);
}

function validate(values, names = RECORDED) {
  const allowed = { ...CHOICES, ...TRAITS, kind: [...routeDefaults().keys()], domain: routeDomains() };
  const bad = names.find((name) => !allowed[name].includes(values[name]));
  if (bad) throw new Error(`${bad} ${values[bad]} is not one of: ${allowed[bad].join(', ')}`);
}

function readLogText() {
  if (!fs.existsSync(LOG)) return '';
  try {
    return fs.readFileSync(LOG, 'utf8');
  } catch (error) {
    console.error(`${LOG} cannot be read and counts as empty: ${error.message}`);
    return '';
  }
}

function readLog() {
  return readLogText().split('\n').flatMap((line, index) => {
    if (!line) return [];
    try {
      const entry = JSON.parse(line);
      if (entry !== null && typeof entry === 'object') return [entry];
    } catch {}
    console.error(`${LOG} line ${index + 1} is not a log entry and is skipped`);
    return [];
  });
}

function readTranscript(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    throw new Error(`cannot read usage file ${file}: ${error.message}`);
  }
  const transcript = readUsage(text);
  for (const line of transcript.skippedLines) console.error(`${file} line ${line} is not JSON and is skipped`);
  if (transcript.usages.length === 0) throw new Error(`usage file ${file} has no message usage`);
  return transcript;
}

function routeDefaultEffort(kind, usage) {
  const effort = routeDefaults().get(kind)?.split('/')[1];
  if (effort) console.error(`effort is not in usage file ${usage}; stored ${effort}, the Route default of "${kind}"`);
  return effort;
}

function record(values) {
  const { cause = '', tokens, outcome, usage, ...fields } = values;
  const transcript = usage === undefined ? {} : readTranscript(usage);
  fields.model ??= transcript.model;
  if (usage !== undefined && fields.model === undefined) throw new Error(`model is not in usage file ${usage}; pass --model`);
  fields.effort ??= transcript.effort ?? (usage === undefined ? undefined : routeDefaultEffort(fields.kind, usage));
  validate({ ...fields, outcome }, [...RECORDED, ...Object.keys(TRAITS).filter((name) => fields[name] !== undefined)]);
  if (outcome !== 'pass' && !cause.trim()) throw new Error(`outcome ${outcome} needs a cause`);
  if (tokens !== undefined && !/^[1-9]\d*$/.test(tokens)) throw new Error(`tokens ${tokens} is not a whole number of at least 1`);
  const entry = { date: new Date().toISOString().slice(0, 10), ...fields, outcome, band: Number(values.band), cause };
  if (tokens) entry.tokens = Number(tokens);
  if (usage !== undefined) {
    entry.cost = usageCost(transcript.usages, fields.model);
    entry.turns = transcript.usages.length;
    const size = Math.max(...transcript.usages.map(contextSize));
    if (!tokens && size > 0) entry.tokens = size;
  }
  appendLine(LOG, JSON.stringify(entry));
}

const average = (numbers) => (numbers.length ? numbers.reduce((sum, number) => sum + number, 0) / numbers.length : null);

function stats(entries, pair) {
  const runs = entries.filter((entry) => `${entry.model}/${entry.effort}` === pair);
  const passes = runs.filter((entry) => entry.outcome === 'pass').length;
  const fails = runs.length - passes;
  const mean = average(runs.map((entry) => entry.tokens).filter((count) => count !== undefined));
  const meanCost = average(runs.map((entry) => entry.cost).filter((dollars) => dollars !== undefined));
  const cost = meanCost === null ? null : (meanCost * runs.length) / passes;
  return { passes, mean, cost, isGood: passes >= MIN_SAMPLES && passes > fails, isTooWeak: fails >= MIN_SAMPLES && fails >= passes };
}

function choose(entries, kind) {
  const pairs = new Map(LADDER.map((pair) => [pair, stats(entries, pair)]));
  const result = (pair, from) => ({ pair, mean: pairs.get(pair).mean ?? pairs.get(from).mean });
  const good = LADDER.filter((pair) => pairs.get(pair).isGood);
  const isPriced = good.every((pair) => pairs.get(pair).cost !== null);
  const anchor = (isPriced ? good.sort((a, b) => pairs.get(a).cost - pairs.get(b).cost) : good)[0];
  if (anchor) {
    const lower = LADDER[LADDER.indexOf(anchor) - 1];
    const stepsDown = lower && kind !== CHECK_KIND && pairs.get(lower).passes < MIN_SAMPLES && !pairs.get(lower).isTooWeak;
    return result(stepsDown ? lower : anchor, anchor);
  }
  const weakest = LADDER.filter((pair) => pairs.get(pair).isTooWeak).at(-1);
  const floor = kind === CHECK_KIND ? LADDER.indexOf(routeDefaults().get(kind)) : 0;
  return weakest && result(LADDER[Math.max(Math.min(LADDER.indexOf(weakest) + 1, LADDER.length - 1), floor)], weakest);
}

const higher = (pair, other) => (LADDER.indexOf(pair) >= LADDER.indexOf(other) ? pair : other);
const kindOf = (kind) => OLD_KINDS.get(kind) ?? kind;
const familyOf = (model) => MODEL_FAMILIES.find((family) => new RegExp(`\\b${family}\\b`).test(String(model ?? '')));
const isLesson = (entry) => entry.outcome === 'model-fail' || (entry.outcome === 'pass' && entry.proof === 'full' && TRAITS.judgment.includes(entry.judgment));

function resolveTraits(input, defaults, domains) {
  const kind = kindOf(input.kind);
  const implied = KIND_TRAITS.get(kind) ?? {};
  const trait = (name, unclear) => (input[name] === undefined ? implied[name] ?? unclear : TRAITS[name].includes(input[name]) ? input[name] : unclear);
  const isJudgmentKind = !defaults.has(kind) || JUDGMENT_KINDS.includes(kind);
  return {
    kind,
    domain: input.domain,
    band: CHOICES.band.includes(input.band) ? Number(input.band) : 3,
    judgment: isJudgmentKind ? 'yes' : trait('judgment', 'yes'),
    proof: trait('proof', 'none'),
    isResearch: RESEARCH_KINDS.includes(kind),
    isCostly: COSTLY_DOMAINS.has(input.domain) || !domains.includes(input.domain),
    routeDefault: defaults.get(kind) ?? JUDGMENT_FLOOR
  };
}

function floorOf(traits, userFloors) {
  const isBuild = !traits.isResearch;
  const floors = [
    ['haiku/low', 'find or summarise'],
    isBuild && [BUILD_FLOOR, 'build'],
    traits.judgment === 'yes' && [JUDGMENT_FLOOR, 'judgment work'],
    isBuild && traits.proof !== 'full' && [JUDGMENT_FLOOR, `build with proof ${traits.proof}`],
    isBuild && traits.band === 3 && [JUDGMENT_FLOOR, 'build of band 3'],
    isBuild && traits.isCostly && [higher(JUDGMENT_FLOOR, traits.routeDefault), `costly domain ${traits.domain}`],
    ...userFloors.map((pair) => [pair, 'user correction'])
  ].filter(Boolean);
  const floor = floors.reduce((best, [pair]) => higher(pair, best), floors[0][0]);
  return [floor, floors.filter(([pair]) => pair === floor).map(([, reason]) => reason).join(', ')];
}

function userFloorPair(entry) {
  const efforts = LADDER.filter((pair) => pair.startsWith(`${entry.model}/`));
  const pair = efforts.find((candidate) => candidate === `${entry.model}/${entry.effort}`) ?? efforts[0];
  return pair ? [pair] : [];
}

function writeLastPick({ kind, domain, judgment }) {
  writeAtomic(path.join(stateDir(), `route-last-pick-${keyOf(process.cwd())}.json`), JSON.stringify({ kind, domain, judgment }));
}

const meanTurnsFor = (recent, kind, bandNumber) =>
  average(recent.filter((entry) => entry.kind === kind && entry.band === bandNumber && entry.turns !== undefined).map((entry) => entry.turns));

function whyLines(keys, entries, meanTurns, bandNumber, turnLimit) {
  const counts = LADDER.flatMap((pair) => {
    const runs = entries.filter((entry) => `${entry.model}/${entry.effort}` === pair);
    const passes = runs.filter((entry) => entry.outcome === 'pass').length;
    return runs.length === 0 ? [] : [`${pair} pass ${passes} model-fail ${runs.length - passes}`];
  });
  return [
    `counted at ${keys.join('+')}: ${counts.join(', ') || 'none'}`,
    `mean turns of band ${bandNumber}: ${meanTurns === null ? 'none' : meanTurns} of split limit ${turnLimit}`
  ];
}

function pick(input) {
  const traits = resolveTraits(input, routeDefaults(), routeDomains());
  const { kind, domain, band: bandNumber } = traits;
  const oldest = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const recent = readLog().filter((entry) => entry.date >= oldest).map((entry) => ({ ...entry, kind: kindOf(entry.kind), model: familyOf(entry.model) }));
  const userFloors = recent.filter((entry) => entry.outcome === USER_FLOOR_OUTCOME && entry.kind === kind && entry.domain === domain).flatMap(userFloorPair);
  const [floor, reason] = floorOf(traits, userFloors);
  writeLastPick(traits);
  const counted = DIAGNOSE_KINDS.includes(kind) ? [] : recent.filter(isLesson);
  const meanTurns = meanTurnsFor(recent, kind, bandNumber);
  const turnLimit = SPLIT_TURN_SHARE * agentMaxTurns(kind);
  const isNearTurnLimit = meanTurns !== null && meanTurns >= turnLimit;
  const query = { kind, domain, band: bandNumber };
  const levels = traits.isCostly ? LEVELS.slice(0, 1) : LEVELS;
  const atLevel = (keys) => counted.filter((entry) => keys.every((key) => entry[key] === query[key]));
  const floorLine = `floor: ${floor} (${reason})`;
  for (const keys of levels) {
    const chosen = choose(atLevel(keys), kind);
    if (!chosen) continue;
    const pair = higher(chosen.pair, floor);
    const isLong = keys.includes('band') && chosen.mean > splitLimit(pair);
    const line = `${pair.replace('/', ' ')}${isLong || isNearTurnLimit ? ' split' : ''}`;
    return [line, `level: ${keys.join('+')}`, floorLine, ...whyLines(keys, atLevel(keys), meanTurns, bandNumber, turnLimit)];
  }
  const isProvenSmallBuild = kind === BUILD_KIND && traits.judgment === 'no' && traits.proof === 'full' && SMALL_BANDS.includes(bandNumber) && !traits.isCostly;
  const line = `${higher(isProvenSmallBuild ? BUILD_FLOOR : traits.routeDefault, floor).replace('/', ' ')}${isNearTurnLimit ? ' split' : ''}`;
  return [line, 'level: default', floorLine, ...whyLines(levels[0], atLevel(levels[0]), meanTurns, bandNumber, turnLimit)];
}

const FAILURES = CHOICES.outcome.filter((outcome) => outcome.endsWith('-fail'));
const STOP = { fails: 3, modelFails: 2 };
const DIAGNOSE_STEP = 'opus/high';

function count(name, text, least) {
  if (!/^\d+$/.test(text ?? '') || Number(text) < least) throw new Error(`--${name} ${text} is not a whole number of at least ${least}`);
  return Number(text);
}

function next({ kind: input, model, effort, outcome, fails: failsText, 'model-fails': modelFailsText }) {
  const kind = kindOf(input);
  validate({ kind, model, effort, outcome }, ['kind', 'model', 'effort', 'outcome']);
  if (!FAILURES.includes(outcome)) throw new Error(`outcome ${outcome} is not one of: ${FAILURES.join(', ')}`);
  const isModelFail = outcome === 'model-fail';
  const fails = count('fails', failsText, 1);
  const modelFails = count('model-fails', modelFailsText, isModelFail ? 1 : 0);
  if (modelFails > fails) throw new Error(`--model-fails ${modelFails} is more than --fails ${fails}`);
  if (fails >= STOP.fails) return `BLOCKED after ${fails} failures`;
  if (modelFails >= STOP.modelFails) return `BLOCKED after ${modelFails} model-fails`;
  const pair = `${model}/${effort}`;
  if (!isModelFail) return pair.replace('/', ' ');
  if (effort === 'max' || !LADDER.some((step) => step.startsWith(`${model}/`))) return `BLOCKED past the top step ${LADDER.at(-1)}`;
  if (!LADDER.includes(pair)) throw new Error(`pair ${pair} is not on the ladder: ${LADDER.join(', ')}`);
  const step = LADDER[LADDER.indexOf(pair) + 1];
  if (!step) return `BLOCKED past the top step ${pair}`;
  return (kind === DIAGNOSE_KIND ? higher(step, DIAGNOSE_STEP) : step).replace('/', ' ');
}

function isoWeek(date) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7));
  const week = Math.ceil(((day - Date.UTC(day.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function report() {
  const groups = new Map();
  for (const entry of readLog()) {
    if (typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) continue;
    const key = `${isoWeek(entry.date)}\t${entry.model}`;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  if (groups.size === 0) return 'no entries';
  const rows = [...groups.keys()].sort().map((key) => {
    const entries = groups.get(key);
    const passes = entries.filter((entry) => entry.outcome === 'pass').length;
    const acceptedRisks = entries.filter((entry) => entry.outcome === 'accepted-risk').length;
    const costs = entries.map((entry) => entry.cost).filter((dollars) => typeof dollars === 'number');
    const mean = average(costs);
    const cost = mean === null ? 'no cost data' : `$${mean.toFixed(2)}`;
    return [...key.split('\t'), String(entries.length), `${passes} of ${entries.length} (${Math.round((passes / entries.length) * 100)}%)${acceptedRisks ? `, ${acceptedRisks} accepted-risk` : ''}`, `${cost} (${costs.length})`];
  });
  const table = [['week', 'model', 'runs', 'pass rate', 'cost (n)'], ...rows];
  const widths = table[0].map((_, index) => Math.max(...table.map((cells) => cells[index].length)));
  return table.map((cells) => cells.map((cell, index) => cell.padEnd(widths[index])).join('  ').trimEnd()).join('\n');
}

try {
  const [command, ...args] = process.argv.slice(2);
  const options = Object.fromEntries([...RECORDED, ...Object.keys(TRAITS), 'cause', 'tokens', 'usage'].map((name) => [name, { type: 'string' }]));
  if (command === 'record') record(parseArgs({ args, options }).values);
  else if (command === 'pick') {
    const { values, positionals } = parseArgs({ args, options: { why: { type: 'boolean' }, judgment: { type: 'string' }, proof: { type: 'string' } }, allowPositionals: true });
    const [kind, domain, band] = positionals;
    const lines = pick({ kind, domain, band, judgment: values.judgment, proof: values.proof });
    console.log((values.why ? lines : lines.slice(0, 1)).join('\n'));
  }
  else if (command === 'next') {
    const counts = { fails: { type: 'string' }, 'model-fails': { type: 'string' } };
    console.log(next(parseArgs({ args, options: { ...options, ...counts } }).values));
  }
  else if (command === 'report') console.log(report());
  else throw new Error(`command ${command} is not one of: record, pick [--why] [--judgment yes|no] [--proof full|partial|none], next, report`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
