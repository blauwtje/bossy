import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from './lib/root.mjs';

const LOG = process.env.EXO_ROUTE_MEMORY || path.join(os.homedir(), '.claude/agent-memory/orchestrator/outcomes.jsonl');
const ORCHESTRATOR = path.join(ROOT, 'agents/orchestrator.md');
const DOMAINS = ['security', 'data', 'backend', 'infra', 'frontend', 'tests', 'docs', 'other'];
const BANDS = ['0', '1', '2', '3'];
const LADDER = ['haiku/low', 'haiku/medium', 'sonnet/medium', 'sonnet/high', 'opus/medium', 'opus/high', 'opus/xhigh'];
const OUTCOMES = ['pass', 'model-fail', 'brief-fail', 'env-fail'];
const COUNTED = ['pass', 'model-fail'];
const LEVELS = [['kind+domain+band', ['kind', 'domain', 'band']], ['kind+band', ['kind', 'band']], ['kind', ['kind']]];
const CHECKER = 'Check the finished work';
const WINDOW_DAYS = 90;
const MIN_SAMPLES = 2;
const SPLIT_TOKENS = 100000;

function oneOf(name, value, allowed) {
  if (!allowed.includes(value)) throw new Error(`${name} ${value} is not one of: ${allowed.join(', ')}`);
  return value;
}

function routeDefaults() {
  const lines = fs.readFileSync(ORCHESTRATOR, 'utf8').split('\n');
  const section = lines.slice(lines.findIndex((line) => line.trim() === '## Route') + 1);
  const end = section.findIndex((line) => line.startsWith('#'));
  const rows = section.slice(0, end < 0 ? undefined : end).filter((line) => line.trim().startsWith('|')).slice(2);
  if (rows.length === 0) throw new Error(`${ORCHESTRATOR} has no table under ## Route`);
  return new Map(rows.map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim())).map(([kind, model, effort]) => [kind, `${model}/${effort}`]));
}

function readLog() {
  if (!fs.existsSync(LOG)) return [];
  const entries = [];
  fs.readFileSync(LOG, 'utf8').split('\n').forEach((line, index) => {
    if (!line) return;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      entry = null;
    }
    if (entry && typeof entry === 'object') entries.push(entry);
    else console.error(`${LOG} line ${index + 1} is not a log entry and is skipped`);
  });
  return entries;
}

function record(values) {
  const kind = oneOf('kind', values.kind, [...routeDefaults().keys()]);
  const domain = oneOf('domain', values.domain, DOMAINS);
  const band = Number(oneOf('band', values.band, BANDS));
  oneOf('model/effort', `${values.model}/${values.effort}`, LADDER);
  const outcome = oneOf('outcome', values.outcome, OUTCOMES);
  const cause = values.cause ?? '';
  if (outcome !== 'pass' && !cause.trim()) throw new Error(`outcome ${outcome} needs a cause`);
  if (values.tokens !== undefined && !/^\d+$/.test(values.tokens)) throw new Error(`tokens ${values.tokens} is not a whole number`);
  const entry = {
    date: new Date().toISOString().slice(0, 10), kind, domain, band, model: values.model, effort: values.effort, outcome, cause
  };
  if (values.tokens !== undefined) entry.tokens = Number(values.tokens);
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  fs.appendFileSync(LOG, `${JSON.stringify(entry)}\n`);
}

function tally(entries) {
  const pairs = new Map();
  for (const entry of entries) {
    const pair = `${entry.model}/${entry.effort}`;
    const stats = pairs.get(pair) ?? { passes: 0, modelFails: 0, tokens: [] };
    if (entry.outcome === 'pass') stats.passes += 1;
    else stats.modelFails += 1;
    if (entry.outcome === 'pass' && entry.tokens !== undefined) stats.tokens.push(entry.tokens);
    pairs.set(pair, stats);
  }
  return pairs;
}

function choose(pairs, kind) {
  const isGood = (pair) => pairs.get(pair).passes >= MIN_SAMPLES && pairs.get(pair).passes > pairs.get(pair).modelFails;
  const isTooWeak = (pair) => pairs.has(pair) && pairs.get(pair).modelFails >= 1 && pairs.get(pair).modelFails >= pairs.get(pair).passes;
  const seen = LADDER.filter((pair) => pairs.has(pair));
  const good = seen.find(isGood);
  if (good) {
    const lower = LADDER[LADDER.indexOf(good) - 1];
    const stepsDown = lower && kind !== CHECKER && !isTooWeak(lower);
    return { pair: stepsDown ? lower : good, anchor: good };
  }
  const weakest = seen.filter(isTooWeak).at(-1);
  if (!weakest) return null;
  return { pair: LADDER[Math.min(LADDER.indexOf(weakest) + 1, LADDER.length - 1)], anchor: weakest };
}

function pick(kind, domain, band) {
  const defaults = routeDefaults();
  oneOf('kind', kind, [...defaults.keys()]);
  oneOf('domain', domain, DOMAINS);
  oneOf('band', band, BANDS);
  const oldest = new Date(Date.now() - WINDOW_DAYS * 86400000).toISOString().slice(0, 10);
  const counted = readLog().filter((entry) => entry.date >= oldest && COUNTED.includes(entry.outcome));
  const query = { kind, domain, band: Number(band) };
  for (const [basis, keys] of LEVELS) {
    const entries = counted.filter((entry) => keys.every((key) => entry[key] === query[key]));
    const pairs = tally(entries);
    const chosen = choose(pairs, kind);
    if (!chosen) continue;
    const [model, effort] = chosen.pair.split('/');
    const { tokens } = pairs.get(chosen.pair) ?? pairs.get(chosen.anchor);
    const avgTokens = tokens.length ? tokens.reduce((sum, value) => sum + value, 0) / tokens.length : null;
    return { model, effort, basis, samples: entries.length, avgTokens, split: avgTokens > SPLIT_TOKENS };
  }
  const [model, effort] = defaults.get(kind).split('/');
  return { model, effort, basis: 'route default', samples: 0, avgTokens: null, split: false };
}

function main([command, ...args]) {
  if (command === 'record') {
    const options = Object.fromEntries(['kind', 'domain', 'band', 'model', 'effort', 'outcome', 'cause', 'tokens'].map((name) => [name, { type: 'string' }]));
    return record(parseArgs({ args, options }).values);
  }
  if (command === 'pick') return console.log(JSON.stringify(pick(...args)));
  throw new Error(`command ${command} is not one of: record, pick`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
