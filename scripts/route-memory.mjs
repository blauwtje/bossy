import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { EFFORTS, familyOf } from './lib/models.mjs';
import { ROOT } from './lib/root.mjs';
import { addRoute, appendOutcome, readOutcomes } from './lib/route-state.mjs';
import { CHECK_KIND, DIAGNOSE_KINDS, JUDGMENT_FLOOR, kindOf, LADDER, liveUserFloors, RESEARCH_KINDS, RISKY_DOMAINS, routeDefaults, routeDomains, ROUTED_KINDS, RULES, stepDown, stepUp, TASK_OUTCOMES } from './lib/route-table.mjs';
import { contextSize, MODEL_FAMILIES, readUsage, usageCost } from './lib/usage.mjs';

const CHOICES = {
  band: ['0', '1', '2', '3'],
  model: MODEL_FAMILIES,
  effort: EFFORTS,
  outcome: TASK_OUTCOMES,
  rule: RULES.map(({ id }) => id)
};
const TRAITS = { judgment: ['yes', 'no'], proof: ['full', 'partial', 'none'] };
const RECORDED = ['kind', 'domain', 'band', 'model', 'effort', 'outcome'];
const [DIAGNOSE_KIND] = DIAGNOSE_KINDS;
const LEVELS = [['kind', 'domain', 'band'], ['kind', 'band'], ['kind']];
const COSTLY_DOMAINS = new Set(RISKY_DOMAINS);
const MIN_SAMPLES = 2;
const SPLIT_TOKENS = { haiku: 80000, default: 100000 };
const splitLimit = (pair) => SPLIT_TOKENS[pair.split('/')[0]] ?? SPLIT_TOKENS.default;
const SPLIT_TURN_SHARE = 0.8;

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
  validate({ ...fields, outcome }, [...RECORDED, ...Object.keys(TRAITS).filter((name) => fields[name] !== undefined), ...(fields.rule === undefined ? [] : ['rule'])]);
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
  appendOutcome(entry);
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
    const lower = stepDown(anchor);
    const stepsDown = lower && kind !== CHECK_KIND && pairs.get(lower).passes < MIN_SAMPLES && !pairs.get(lower).isTooWeak;
    return result(stepsDown ? lower : anchor, anchor);
  }
  const weakest = LADDER.filter((pair) => pairs.get(pair).isTooWeak).at(-1);
  const floor = kind === CHECK_KIND ? LADDER.indexOf(routeDefaults().get(kind)) : 0;
  return weakest && result(LADDER[Math.max(LADDER.indexOf(stepUp(weakest) ?? weakest), floor)], weakest);
}

const higher = (pair, other) => (LADDER.indexOf(pair) >= LADDER.indexOf(other) ? pair : other);
const isLesson = (entry) => entry.outcome === 'model-fail' || (entry.outcome === 'pass' && entry.proof === 'full' && TRAITS.judgment.includes(entry.judgment));

function resolveTraits(input, defaults, domains) {
  const kind = kindOf(input.kind);
  if (ROUTED_KINDS.includes(kind)) throw new Error(`pick does not route "${kind}"; run: bossy route "${kind}" ${input.domain ?? '<domain>'}`);
  const isResearch = RESEARCH_KINDS.includes(kind);
  return {
    kind,
    domain: input.domain,
    band: CHOICES.band.includes(input.band) ? Number(input.band) : 3,
    judgment: isResearch && [undefined, 'no'].includes(input.judgment) ? 'no' : 'yes',
    isResearch,
    isCostly: COSTLY_DOMAINS.has(input.domain) || !domains.includes(input.domain),
    routeDefault: defaults.get(kind) ?? JUDGMENT_FLOOR
  };
}

function floorOf(traits, userFloors) {
  const floors = [
    ['haiku/low', 'find or summarise'],
    traits.judgment === 'yes' && [JUDGMENT_FLOOR, 'judgment work'],
    !traits.isResearch && traits.isCostly && [traits.routeDefault, `costly domain ${traits.domain}`],
    ...userFloors.map((pair) => [pair, 'user correction'])
  ].filter(Boolean);
  const floor = floors.reduce((best, [pair]) => higher(pair, best), floors[0][0]);
  return [floor, floors.filter(([pair]) => pair === floor).map(([, reason]) => reason).join(', ')];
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

function pickLines(traits) {
  const { kind, domain, band: bandNumber } = traits;
  const oldest = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const recent = readOutcomes().filter((entry) => entry.date >= oldest).map((entry) => ({ ...entry, kind: kindOf(entry.kind), model: familyOf(entry.model) }));
  const userFloors = liveUserFloors(recent, kind, domain);
  const [floor, reason] = floorOf(traits, userFloors);
  const counted = recent.filter(isLesson);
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
  const line = `${higher(traits.routeDefault, floor).replace('/', ' ')}${isNearTurnLimit ? ' split' : ''}`;
  return [line, 'level: default', floorLine, ...whyLines(levels[0], atLevel(levels[0]), meanTurns, bandNumber, turnLimit)];
}

function pick(input) {
  const traits = resolveTraits(input, routeDefaults(), routeDomains());
  const lines = pickLines(traits);
  const [model, effort] = lines[0].split(' ');
  addRoute(process.cwd(), { ...traits, model, effort, rule: null });
  return lines;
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
  const step = stepUp(pair);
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
  for (const entry of readOutcomes()) {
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
  const options = Object.fromEntries([...RECORDED, ...Object.keys(TRAITS), 'cause', 'tokens', 'usage', 'rule'].map((name) => [name, { type: 'string' }]));
  if (command === 'record') record(parseArgs({ args, options }).values);
  else if (command === 'pick') {
    const { values, positionals } = parseArgs({ args, options: { why: { type: 'boolean' }, judgment: { type: 'string' } }, allowPositionals: true });
    const [kind, domain, band] = positionals;
    const lines = pick({ kind, domain, band, judgment: values.judgment });
    console.log((values.why ? lines : lines.slice(0, 1)).join('\n'));
  }
  else if (command === 'next') {
    const counts = { fails: { type: 'string' }, 'model-fails': { type: 'string' } };
    console.log(next(parseArgs({ args, options: { ...options, ...counts } }).values));
  }
  else if (command === 'report') console.log(report());
  else throw new Error(`command ${command} is not one of: record, pick [--why] [--judgment yes|no], next, report`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
