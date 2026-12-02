import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const SCRIPT = path.join(REPOSITORY_ROOT, 'scripts/route-memory.mjs');
const BUILD = 'Build a harder or longer task';
const CHECK = 'Check the finished work';
const DAY = 86400000;

function newLog() {
  return path.join(tempDir('route-memory-'), 'nested', 'outcomes.jsonl');
}

function run(log, ...args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, EXO_ROUTE_MEMORY: log } });
}

function isoDay(daysAgo) {
  return new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);
}

function seed(log, { kind = BUILD, domain = 'backend', band = 2, pair, outcome, tokens = 1000, cost, count = 1, daysAgo = 0 }) {
  const [model, effort] = pair.split('/');
  const entry = { date: isoDay(daysAgo), kind, domain, band, model, effort, outcome, cause: outcome === 'pass' ? '' : 'seeded', tokens: tokens || undefined, cost };
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.appendFileSync(log, `${JSON.stringify(entry)}\n`.repeat(count));
}

function pick(log, kind = BUILD, domain = 'backend', band = 2) {
  const result = run(log, 'pick', kind, domain, String(band));
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

const recordArgs = (changes = {}) => Object.entries({
  kind: BUILD, domain: 'frontend', band: '1', model: 'sonnet', effort: 'high', outcome: 'pass', tokens: '21000', ...changes
}).filter(([, value]) => value !== null).flatMap(([key, value]) => [`--${key}`, value]);

test('record appends one JSON line per call and creates the folder', () => {
  const log = newLog();
  assert.equal(run(log, 'record', ...recordArgs()).status, 0);
  assert.equal(run(log, 'record', ...recordArgs({ domain: 'security', outcome: 'model-fail', cause: 'missed the injection' })).status, 0);
  const lines = fs.readFileSync(log, 'utf8').trimEnd().split('\n').map((line) => JSON.parse(line));
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[0], {
    date: isoDay(0), kind: BUILD, domain: 'frontend', band: 1, model: 'sonnet', effort: 'high', outcome: 'pass', cause: '', tokens: 21000
  });
  assert.equal(lines[1].cause, 'missed the injection');
  assert.equal(lines[1].domain, 'security');
});

const REJECTED = {
  'a kind that is no Task cell': [{ kind: 'Build a clear task' }, /Build a clear task/],
  'a kind with different case': [{ kind: 'find a file or a fact' }, /find a file or a fact/],
  'a domain outside the list': [{ domain: 'devops' }, /devops/],
  'a band above 3': [{ band: '4' }, /band 4/],
  'a band that is no number': [{ band: 'two' }, /band two/],
  'a fractional band': [{ band: '1.5' }, /band 1\.5/],
  'a model that is no family': [{ model: 'gpt', effort: 'high' }, /gpt/],
  'an effort outside the list': [{ effort: 'ultra' }, /ultra/],
  'an outcome outside the list': [{ outcome: 'maybe' }, /maybe/],
  'a model-fail with no cause': [{ outcome: 'model-fail' }, /model-fail needs a cause/],
  'a brief-fail with a blank cause': [{ outcome: 'brief-fail', cause: '  ' }, /brief-fail needs a cause/],
  'tokens that are no number': [{ tokens: '12k' }, /tokens 12k/],
  'tokens of 0': [{ tokens: '0' }, /tokens 0/]
};

for (const [label, [changes, pattern]] of Object.entries(REJECTED)) {
  test(`record rejects ${label}, names it and writes nothing`, () => {
    const log = newLog();
    const result = run(log, 'record', ...recordArgs(changes));
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, pattern);
    assert.equal(fs.existsSync(log), false);
  });
}
test('record accepts a run the user asked at fable and max, though pick never ranks it', () => {
  const log = newLog();
  assert.equal(run(log, 'record', ...recordArgs({ model: 'fable', effort: 'max' })).status, 0);
  assert.equal(JSON.parse(fs.readFileSync(log, 'utf8')).model, 'fable');
});

test('pick skips log lines whose pair is off the ladder', () => {
  const log = newLog();
  seed(log, { pair: 'opus/max', outcome: 'pass', count: 3 });
  seed(log, { pair: 'fable/high', outcome: 'model-fail', count: 3 });
  assert.equal(pick(log), 'sonnet high');
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 2 });
  assert.equal(pick(log), 'opus medium');
});

test('pick rejects a kind and a domain outside the lists, naming them', () => {
  const log = newLog();
  assert.match(run(log, 'pick', 'Build a clear task', 'backend', '1').stderr, /Build a clear task/);
  assert.match(run(log, 'pick', BUILD, 'devops', '1').stderr, /devops/);
  assert.match(run(log, 'pick', BUILD, 'backend', '7').stderr, /band 7/);
});

test('an empty or missing log prints the Route default of the kind, as one line', () => {
  const log = newLog();
  assert.equal(pick(log), 'sonnet high');
  assert.equal(pick(log, 'Find a file or a fact'), 'haiku medium');
});

test('2 passes make a pair good and the pick steps one lower to explore', () => {
  const log = newLog();
  seed(log, { pair: 'opus/medium', outcome: 'pass', count: 2 });
  assert.equal(pick(log), 'sonnet high');
});

test('1 pass is not enough and the level falls through to the default', () => {
  const log = newLog();
  seed(log, { pair: 'opus/xhigh', outcome: 'pass' });
  assert.equal(pick(log), 'sonnet high');
});

test('2 passes on two different pairs make no pair good', () => {
  const log = newLog();
  seed(log, { pair: 'opus/xhigh', outcome: 'pass' });
  seed(log, { pair: 'haiku/low', outcome: 'pass' });
  assert.equal(pick(log), 'sonnet high');
});

test('a pair with 2 passes and 2 model-fails is not good', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 2 });
  seed(log, { pair: 'opus/high', outcome: 'model-fail', count: 2 });
  assert.equal(pick(log), 'opus xhigh');
});

test('the lower step is skipped when that pair is too-weak', () => {
  const log = newLog();
  seed(log, { pair: 'opus/medium', outcome: 'pass', count: 2 });
  seed(log, { pair: 'sonnet/high', outcome: 'model-fail' });
  assert.equal(pick(log), 'opus medium');
});

test('a lower pair with 1 pass is still explored', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 2 });
  seed(log, { pair: 'opus/medium', outcome: 'pass' });
  assert.equal(pick(log), 'opus medium');
});

test('the lowest rung has no step lower', () => {
  const log = newLog();
  seed(log, { pair: 'haiku/low', outcome: 'pass', count: 2 });
  assert.equal(pick(log), 'haiku low');
});

test('record --usage stores the cost of each message once, priced by the --model family', () => {
  const log = newLog();
  const usage = path.join(tempDir('route-memory-usage-'), 'worker.jsonl');
  const turn = (id, counts) => JSON.stringify({ type: 'assistant', message: { id, model: 'claude-haiku-5-5', usage: counts } });
  const first = { input_tokens: 10, cache_creation_input_tokens: 200, cache_read_input_tokens: 1000, output_tokens: 50 };
  const second = { input_tokens: 4, cache_creation_input_tokens: 0, cache_read_input_tokens: 3000, output_tokens: 300 };
  fs.writeFileSync(usage, [turn('msg_1', first), turn('msg_1', first), turn('msg_2', second), JSON.stringify({ type: 'user' })].join('\n'));
  assert.equal(run(log, 'record', ...recordArgs({ model: 'haiku', effort: 'low', usage })).status, 0);
  const [line] = fs.readFileSync(log, 'utf8').trimEnd().split('\n').map((text) => JSON.parse(text));
  assert.ok(Math.abs(line.cost - 0.0002414) < 1e-12, `cost ${line.cost}`);
});

test('record --usage names the file when it is missing or holds no usage lines', () => {
  const log = newLog();
  const missing = path.join(tempDir('route-memory-usage-'), 'missing.jsonl');
  const missingResult = run(log, 'record', ...recordArgs({ usage: missing }));
  assert.notEqual(missingResult.status, 0);
  assert.ok(missingResult.stderr.includes(missing), missingResult.stderr);
  const empty = path.join(tempDir('route-memory-usage-'), 'empty.jsonl');
  fs.writeFileSync(empty, `${JSON.stringify({ type: 'user' })}\n`);
  const emptyResult = run(log, 'record', ...recordArgs({ usage: empty }));
  assert.notEqual(emptyResult.status, 0);
  assert.ok(emptyResult.stderr.includes(empty), emptyResult.stderr);
  assert.equal(fs.existsSync(log), false);
});

test('pick ranks by cost per pass, so a pair with more tokens and a lower cost wins', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 2, tokens: 90000, cost: 0.1 });
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 2, tokens: 20000, cost: 0.5 });
  seed(log, { pair: 'opus/medium', outcome: 'model-fail' });
  assert.equal(pick(log), 'opus high');
});

test('split still follows the mean tokens, whatever the cost', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 2, tokens: 150000, cost: 0.01 });
  seed(log, { pair: 'opus/medium', outcome: 'model-fail' });
  assert.equal(pick(log), 'opus high split');
});

test('a dearer rung that is cheaper per pass beats a lower good pair', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 2, tokens: 100000, cost: 0.4 });
  seed(log, { pair: 'opus/medium', outcome: 'pass', count: 2, tokens: 20000, cost: 0.2 });
  assert.equal(pick(log), 'opus medium');
});

test('the same cost per pass keeps the lower rung', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 2, tokens: 20000, cost: 0.2 });
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 2, tokens: 10000, cost: 0.2 });
  seed(log, { pair: 'sonnet/medium', outcome: 'model-fail' });
  assert.equal(pick(log), 'sonnet high');
});

test('model-fail cost counts in the cost per pass', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 3, cost: 0.01 });
  seed(log, { pair: 'sonnet/high', outcome: 'model-fail', count: 2, cost: 0.05 });
  seed(log, { pair: 'opus/medium', outcome: 'pass', count: 2, cost: 0.02 });
  assert.equal(pick(log), 'opus medium');
});

test('an attempt without cost takes the mean of the pair', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 2, cost: 0.04 });
  seed(log, { pair: 'sonnet/high', outcome: 'pass', tokens: 0 });
  seed(log, { pair: 'opus/medium', outcome: 'pass', count: 2, cost: 0.03 });
  assert.equal(pick(log), 'opus medium');
});

test('a pair with no cost at all ranks after a pair with a known cost', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 2, tokens: 0 });
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 2, cost: 0.1 });
  seed(log, { pair: 'opus/medium', outcome: 'model-fail' });
  assert.equal(pick(log), 'opus high');
});

test('unknown costs fall back to ladder order', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 2, tokens: 0 });
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 2, tokens: 0 });
  seed(log, { pair: 'sonnet/medium', outcome: 'model-fail' });
  assert.equal(pick(log), 'sonnet high');
});

test('fallback: no data at kind+domain+band uses kind+band, and one pass there is skipped', () => {
  const log = newLog();
  seed(log, { domain: 'data', pair: 'opus/high', outcome: 'pass', count: 2 });
  seed(log, { domain: 'backend', pair: 'haiku/low', outcome: 'pass' });
  assert.equal(pick(log), 'opus medium');
});

test('the specific level wins when it holds a good pair', () => {
  const log = newLog();
  seed(log, { domain: 'data', pair: 'haiku/low', outcome: 'pass', count: 5 });
  seed(log, { domain: 'backend', pair: 'opus/xhigh', outcome: 'pass', count: 2 });
  assert.equal(pick(log), 'opus high');
});

test('fallback: a task of another band uses the kind level', () => {
  const log = newLog();
  seed(log, { domain: 'docs', band: 1, pair: 'sonnet/medium', outcome: 'pass', count: 2 });
  seed(log, { kind: 'Find a file or a fact', pair: 'opus/xhigh', outcome: 'pass', count: 4 });
  assert.equal(pick(log, BUILD, 'security', 3), 'haiku medium');
});

test('a second level is only used when the first holds no good or too-weak pair', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'brief-fail', count: 4 });
  seed(log, { domain: 'data', pair: 'opus/high', outcome: 'pass', count: 2 });
  assert.equal(pick(log), 'opus medium');
});

test('Check the finished work never steps below its pair', () => {
  const log = newLog();
  seed(log, { kind: CHECK, pair: 'opus/medium', outcome: 'pass', count: 3 });
  assert.equal(pick(log, CHECK), 'opus medium');
  seed(log, { kind: BUILD, pair: 'opus/medium', outcome: 'pass', count: 3 });
  assert.equal(pick(log), 'sonnet high');
});

test('Check the finished work keeps a good pair above its default', () => {
  const log = newLog();
  seed(log, { kind: CHECK, pair: 'opus/high', outcome: 'pass', count: 2 });
  assert.equal(pick(log, CHECK), 'opus high');
});

test('a too-weak pair sends the pick one step above its highest too-weak pair', () => {
  const log = newLog();
  seed(log, { pair: 'haiku/medium', outcome: 'model-fail' });
  seed(log, { pair: 'sonnet/medium', outcome: 'model-fail' });
  seed(log, { pair: 'sonnet/medium', outcome: 'pass' });
  assert.equal(pick(log), 'sonnet high');
});

test('stepping up caps at opus/xhigh', () => {
  const log = newLog();
  seed(log, { pair: 'opus/xhigh', outcome: 'model-fail', count: 2 });
  assert.equal(pick(log), 'opus xhigh');
});

test('a too-weak pair above the default still sets the start', () => {
  const log = newLog();
  seed(log, { kind: 'Find a file or a fact', pair: 'sonnet/medium', outcome: 'model-fail', count: 2 });
  assert.equal(pick(log, 'Find a file or a fact'), 'sonnet high');
});

test('one model-fail at the default makes the next pick one step higher', () => {
  const log = newLog();
  seed(log, { domain: 'frontend', pair: 'sonnet/high', outcome: 'model-fail' });
  assert.equal(pick(log, BUILD, 'frontend', 2), 'opus medium');
});

test('brief-fail and env-fail never count for or against a pair', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 2 });
  seed(log, { pair: 'sonnet/high', outcome: 'brief-fail', count: 5, tokens: 900000 });
  seed(log, { pair: 'sonnet/high', outcome: 'env-fail', count: 3, tokens: 900000 });
  seed(log, { pair: 'sonnet/medium', outcome: 'brief-fail', count: 4 });
  assert.equal(pick(log), 'sonnet medium');
});

test('only brief-fail and env-fail lines give the Route default', () => {
  const log = newLog();
  seed(log, { pair: 'haiku/low', outcome: 'brief-fail', count: 3 });
  seed(log, { pair: 'haiku/low', outcome: 'env-fail', count: 3 });
  assert.equal(pick(log), 'sonnet high');
});

test('lines older than 90 days are ignored and lines of 89 days count', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 4, daysAgo: 91 });
  assert.equal(pick(log), 'sonnet high');
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 2, daysAgo: 89 });
  assert.equal(pick(log), 'opus medium');
});

test('split needs a mean of more than 100000 tokens per attempt', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'pass', tokens: 60000 });
  seed(log, { pair: 'sonnet/high', outcome: 'pass', tokens: 140000 });
  seed(log, { pair: 'sonnet/medium', outcome: 'model-fail' });
  assert.equal(pick(log), 'sonnet high');
  seed(log, { pair: 'sonnet/high', outcome: 'pass', tokens: 160000 });
  assert.equal(pick(log), 'sonnet high split');
});

test('model-fail tokens count in the mean that decides split', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 2, tokens: 50000 });
  seed(log, { pair: 'sonnet/high', outcome: 'model-fail', tokens: 900000 });
  seed(log, { pair: 'sonnet/medium', outcome: 'model-fail' });
  assert.equal(pick(log), 'sonnet high split');
});

test('a step down with no data of its own takes split from the anchor pair', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 2, tokens: 150000 });
  seed(log, { pair: 'opus/medium', outcome: 'pass', tokens: 0 });
  assert.equal(pick(log), 'opus medium split');
});

test('a level that names no good and no too-weak pair falls through to the coarser level', () => {
  const log = newLog();
  seed(log, { domain: 'data', pair: 'haiku/low', outcome: 'pass', count: 5 });
  seed(log, { domain: 'frontend', pair: 'sonnet/high', outcome: 'pass' });
  seed(log, { domain: 'frontend', pair: 'opus/high', outcome: 'pass' });
  assert.equal(pick(log, BUILD, 'frontend', 2), 'haiku low');
});

test('a truncated log line is skipped with one warning naming its line', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass' });
  fs.appendFileSync(log, '{"date":"2026-11\n');
  seed(log, { pair: 'opus/high', outcome: 'pass' });
  const result = run(log, 'pick', BUILD, 'backend', '2');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'opus medium');
  assert.equal(result.stderr.trim().split('\n').length, 1);
  assert.match(result.stderr, /line 2/);
});

test('record without tokens omits the field', () => {
  const log = newLog();
  assert.equal(run(log, 'record', ...recordArgs({ tokens: null })).status, 0);
  const [line] = fs.readFileSync(log, 'utf8').trimEnd().split('\n').map((text) => JSON.parse(text));
  assert.equal('tokens' in line, false);
});

test('a log line that is JSON but not an entry is skipped with a warning', () => {
  const log = newLog();
  seed(log, { pair: 'haiku/medium', outcome: 'pass', count: 2 });
  fs.appendFileSync(log, 'null\n42\n');
  const result = run(log, 'pick', BUILD, 'backend', '2');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /line 3/);
  assert.equal(result.stdout.trim(), 'haiku low');
});
