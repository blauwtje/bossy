import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from './lib/root.mjs';
import { CHECK_KIND, DIAGNOSE_KINDS, RESEARCH_KINDS, routeRows, sectionLines } from './lib/route-table.mjs';
import { appendLine } from './lib/state-files.mjs';
import { contextSize, MODEL_FAMILIES, readUsage, usageCost } from './lib/usage.mjs';

const LOG = process.env.BOSSY_ROUTE_MEMORY || path.join(os.homedir(), '.claude/agent-memory/orchestrator/outcomes.jsonl');
const ORCHESTRATOR = path.join(ROOT, 'agents/orchestrator.md');
const LADDER = ['haiku/low', 'haiku/medium', 'haiku/high', 'sonnet/medium', 'sonnet/high', 'opus/medium', 'opus/high', 'opus/xhigh'];
const CHOICES = {
  band: ['0', '1', '2', '3'],
  model: MODEL_FAMILIES,
  effort: ['low', 'medium', 'high', 'xhigh', 'max'],
  outcome: ['pass', 'model-fail', 'brief-fail', 'env-fail']
};
const RECORDED = ['kind', 'domain', 'band', 'model', 'effort', 'outcome'];
const LEVELS = [['kind', 'domain', 'band'], ['kind', 'band'], ['kind']];
const SPECIFIC_ONLY_DOMAINS = new Set(['security', 'data']);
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
  const rows = routeRows(orchestratorLines());
  if (rows.length === 0) throw new Error(`${ORCHESTRATOR} has no table under ## Route`);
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
  const allowed = { ...CHOICES, kind: [...routeDefaults().keys()], domain: routeDomains() };
  const bad = names.find((name) => !allowed[name].includes(values[name]));
  if (bad) throw new Error(`${bad} ${values[bad]} is not one of: ${allowed[bad].join(', ')}`);
}

function readLog() {
  return (fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n') : []).flatMap((line, index) => {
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
  validate({ ...fields, outcome });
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

function pick(kind, domain, band) {
  validate({ kind, domain, band }, ['kind', 'domain', 'band']);
  const bandNumber = Number(band);
  const oldest = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const recent = readLog().filter((entry) => entry.date >= oldest);
  const counted = DIAGNOSE_KINDS.includes(kind) ? [] : recent.filter((entry) => ['pass', 'model-fail'].includes(entry.outcome));
  const meanTurns = meanTurnsFor(recent, kind, bandNumber);
  const turnLimit = SPLIT_TURN_SHARE * agentMaxTurns(kind);
  const isNearTurnLimit = meanTurns !== null && meanTurns >= turnLimit;
  const query = { kind, domain, band: bandNumber };
  const levels = SPECIFIC_ONLY_DOMAINS.has(domain) ? LEVELS.slice(0, 1) : LEVELS;
  const atLevel = (keys) => counted.filter((entry) => keys.every((key) => entry[key] === query[key]));
  for (const keys of levels) {
    const chosen = choose(atLevel(keys), kind);
    if (!chosen) continue;
    const isLong = keys.includes('band') && chosen.mean > splitLimit(chosen.pair);
    const line = `${chosen.pair.replace('/', ' ')}${isLong || isNearTurnLimit ? ' split' : ''}`;
    return [line, `level: ${keys.join('+')}`, ...whyLines(keys, atLevel(keys), meanTurns, bandNumber, turnLimit)];
  }
  const line = `${routeDefaults().get(kind).replace('/', ' ')}${isNearTurnLimit ? ' split' : ''}`;
  return [line, 'level: default', ...whyLines(levels[0], atLevel(levels[0]), meanTurns, bandNumber, turnLimit)];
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
    const costs = entries.map((entry) => entry.cost).filter((dollars) => typeof dollars === 'number');
    const mean = average(costs);
    const cost = mean === null ? 'no cost data' : `$${mean.toFixed(2)}`;
    return [...key.split('\t'), String(entries.length), `${passes} of ${entries.length} (${Math.round((passes / entries.length) * 100)}%)`, `${cost} (${costs.length})`];
  });
  const table = [['week', 'model', 'runs', 'pass rate', 'cost (n)'], ...rows];
  const widths = table[0].map((_, index) => Math.max(...table.map((cells) => cells[index].length)));
  return table.map((cells) => cells.map((cell, index) => cell.padEnd(widths[index])).join('  ').trimEnd()).join('\n');
}

try {
  const [command, ...args] = process.argv.slice(2);
  const options = Object.fromEntries([...RECORDED, 'cause', 'tokens', 'usage'].map((name) => [name, { type: 'string' }]));
  if (command === 'record') record(parseArgs({ args, options }).values);
  else if (command === 'pick') {
    const { values, positionals } = parseArgs({ args, options: { why: { type: 'boolean' } }, allowPositionals: true });
    const lines = pick(...positionals);
    console.log((values.why ? lines : lines.slice(0, 1)).join('\n'));
  }
  else if (command === 'report') console.log(report());
  else throw new Error(`command ${command} is not one of: record, pick [--why], report`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
