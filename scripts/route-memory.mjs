import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from './lib/root.mjs';

const LOG = process.env.EXO_ROUTE_MEMORY || path.join(os.homedir(), '.claude/agent-memory/orchestrator/outcomes.jsonl');
const ORCHESTRATOR = path.join(ROOT, 'agents/orchestrator.md');
const LADDER = ['haiku/low', 'haiku/medium', 'sonnet/medium', 'sonnet/high', 'opus/medium', 'opus/high', 'opus/xhigh'];
const PRICE = {
  haiku: { input: 0.1, write: 0.125, read: 0.01, output: 0.5 },
  sonnet: { input: 2, write: 2.5, read: 0.1, output: 10 },
  opus: { input: 4, write: 5, read: 0.2, output: 20 },
  fable: { input: 8, write: 10, read: 0.2, output: 40 }
};
const DOMAINS = ['security', 'data', 'backend', 'infra', 'frontend', 'tests', 'docs', 'other'];
const CHOICES = {
  domain: DOMAINS,
  band: ['0', '1', '2', '3'],
  model: Object.keys(PRICE),
  effort: ['low', 'medium', 'high', 'xhigh', 'max'],
  outcome: ['pass', 'model-fail', 'brief-fail', 'env-fail']
};
const RECORDED = ['kind', ...Object.keys(CHOICES)];
const LEVELS = [['kind', 'domain', 'band'], ['kind', 'band'], ['kind']];
const CHECKER = 'Check the finished work';
const MIN_SAMPLES = 2;
const SPLIT_TOKENS = 100000;

function routeDefaults() {
  const section = fs.readFileSync(ORCHESTRATOR, 'utf8').split('\n## Route\n')[1]?.split('\n#')[0] ?? '';
  const rows = [...section.matchAll(/^\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|$/gm)].slice(2);
  if (rows.length === 0) throw new Error(`${ORCHESTRATOR} has no table under ## Route`);
  return new Map(rows.map(([, kind, model, effort]) => [kind, `${model}/${effort}`]));
}

function validate(values, names = RECORDED) {
  const allowed = { ...CHOICES, kind: [...routeDefaults().keys()] };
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

function usageCost(file, family) {
  const usageById = new Map();
  try {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const message = line ? JSON.parse(line).message : undefined;
      if (message?.usage) usageById.set(message.id, message.usage);
    }
  } catch (error) {
    throw new Error(`cannot read usage file ${file}: ${error.message}`);
  }
  if (usageById.size === 0) throw new Error(`usage file ${file} has no message usage`);
  const rate = PRICE[family];
  const perMillion = [...usageById.values()].reduce((sum, usage) => {
    const { input_tokens = 0, cache_creation_input_tokens = 0, cache_read_input_tokens = 0, output_tokens = 0 } = usage;
    return sum + input_tokens * rate.input + cache_creation_input_tokens * rate.write + cache_read_input_tokens * rate.read + output_tokens * rate.output;
  }, 0);
  return perMillion / 1e6;
}

function record(values) {
  validate(values);
  const { cause = '', tokens, outcome, usage, ...fields } = values;
  if (outcome !== 'pass' && !cause.trim()) throw new Error(`outcome ${outcome} needs a cause`);
  if (tokens !== undefined && !/^[1-9]\d*$/.test(tokens)) throw new Error(`tokens ${tokens} is not a whole number of at least 1`);
  const entry = { date: new Date().toISOString().slice(0, 10), ...fields, outcome, band: Number(values.band), cause };
  if (tokens) entry.tokens = Number(tokens);
  if (usage !== undefined) entry.cost = usageCost(usage, values.model);
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  fs.appendFileSync(LOG, `${JSON.stringify(entry)}\n`);
}

const average = (numbers) => (numbers.length ? numbers.reduce((sum, number) => sum + number, 0) / numbers.length : null);

function stats(entries, pair) {
  const runs = entries.filter((entry) => `${entry.model}/${entry.effort}` === pair);
  const passes = runs.filter((entry) => entry.outcome === 'pass').length;
  const fails = runs.length - passes;
  const mean = average(runs.map((entry) => entry.tokens).filter((count) => count !== undefined));
  const meanCost = average(runs.map((entry) => entry.cost).filter((dollars) => dollars !== undefined));
  const cost = meanCost === null ? Infinity : (meanCost * runs.length) / passes;
  return { passes, mean, cost, isGood: passes >= MIN_SAMPLES && passes > fails, isTooWeak: fails >= 1 && fails >= passes };
}

function choose(entries, kind) {
  const pairs = new Map(LADDER.map((pair) => [pair, stats(entries, pair)]));
  const result = (pair, from) => ({ pair, mean: pairs.get(pair).mean ?? pairs.get(from).mean });
  const anchor = LADDER.filter((pair) => pairs.get(pair).isGood).sort((a, b) => pairs.get(a).cost - pairs.get(b).cost)[0];
  if (anchor) {
    const lower = LADDER[LADDER.indexOf(anchor) - 1];
    const stepsDown = lower && kind !== CHECKER && pairs.get(lower).passes < MIN_SAMPLES && !pairs.get(lower).isTooWeak;
    return result(stepsDown ? lower : anchor, anchor);
  }
  const weakest = LADDER.filter((pair) => pairs.get(pair).isTooWeak).at(-1);
  return weakest && result(LADDER[Math.min(LADDER.indexOf(weakest) + 1, LADDER.length - 1)], weakest);
}

function pick(kind, domain, band) {
  validate({ kind, domain, band }, ['kind', 'domain', 'band']);
  const oldest = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const counted = readLog().filter((entry) => entry.date >= oldest && ['pass', 'model-fail'].includes(entry.outcome));
  const query = { kind, domain, band: Number(band) };
  for (const keys of LEVELS) {
    const chosen = choose(counted.filter((entry) => keys.every((key) => entry[key] === query[key])), kind);
    if (chosen) return `${chosen.pair.replace('/', ' ')}${chosen.mean > SPLIT_TOKENS ? ' split' : ''}`;
  }
  return routeDefaults().get(kind).replace('/', ' ');
}

try {
  const [command, ...args] = process.argv.slice(2);
  const options = Object.fromEntries([...RECORDED, 'cause', 'tokens', 'usage'].map((name) => [name, { type: 'string' }]));
  if (command === 'record') record(parseArgs({ args, options }).values);
  else if (command === 'pick') console.log(pick(...args));
  else throw new Error(`command ${command} is not one of: record, pick`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
