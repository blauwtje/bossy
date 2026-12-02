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

function seed(log, { kind = BUILD, domain = 'backend', band = 2, pair, outcome, tokens = 1000, count = 1, daysAgo = 0 }) {
  const [model, effort] = pair.split('/');
  const entry = { date: isoDay(daysAgo), kind, domain, band, model, effort, outcome, cause: outcome === 'pass' ? '' : 'seeded', tokens };
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.appendFileSync(log, `${JSON.stringify(entry)}\n`.repeat(count));
}

function pick(log, kind = BUILD, domain = 'backend', band = 2) {
  const result = run(log, 'pick', kind, domain, String(band));
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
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
  'a pair off the ladder': [{ model: 'sonnet', effort: 'xhigh' }, /sonnet\/xhigh/],
  'haiku with high effort': [{ model: 'haiku', effort: 'high' }, /haiku\/high/],
  'an outcome outside the list': [{ outcome: 'maybe' }, /maybe/],
  'a model-fail with no cause': [{ outcome: 'model-fail' }, /model-fail needs a cause/],
  'a brief-fail with a blank cause': [{ outcome: 'brief-fail', cause: '  ' }, /brief-fail needs a cause/],
  'tokens that are no number': [{ tokens: '12k' }, /tokens 12k/]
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

test('pick rejects a kind and a domain outside the lists, naming them', () => {
  const log = newLog();
  assert.match(run(log, 'pick', 'Build a clear task', 'backend', '1').stderr, /Build a clear task/);
  assert.match(run(log, 'pick', BUILD, 'devops', '1').stderr, /devops/);
  assert.match(run(log, 'pick', BUILD, 'backend', '7').stderr, /band 7/);
});

test('an empty or missing log gives the Route default of the kind', () => {
  const log = newLog();
  assert.deepEqual(pick(log), { model: 'sonnet', effort: 'high', basis: 'route default', samples: 0, avgTokens: null, split: false });
  assert.deepEqual(pick(log, 'Find a file or a fact'), { model: 'haiku', effort: 'low', basis: 'route default', samples: 0, avgTokens: null, split: false });
});

test('2 passes make a pair good and the pick steps one lower', () => {
  const log = newLog();
  seed(log, { pair: 'opus/medium', outcome: 'pass', count: 2, tokens: 30000 });
  assert.deepEqual(pick(log), { model: 'sonnet', effort: 'high', basis: 'kind+domain+band', samples: 2, avgTokens: 30000, split: false });
});

test('1 pass is not enough and the level falls through to the default', () => {
  const log = newLog();
  seed(log, { pair: 'opus/xhigh', outcome: 'pass' });
  assert.deepEqual(pick(log), { model: 'sonnet', effort: 'high', basis: 'route default', samples: 0, avgTokens: null, split: false });
});

test('2 passes on two different pairs make no pair good', () => {
  const log = newLog();
  seed(log, { pair: 'opus/xhigh', outcome: 'pass' });
  seed(log, { pair: 'haiku/low', outcome: 'pass' });
  assert.equal(pick(log).basis, 'route default');
});

test('a pair with 2 passes and 2 model-fails is not good', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 2 });
  seed(log, { pair: 'opus/high', outcome: 'model-fail', count: 2 });
  const result = pick(log);
  assert.equal(`${result.model}/${result.effort}`, 'opus/xhigh');
});

test('the lower step is skipped when that pair is too-weak', () => {
  const log = newLog();
  seed(log, { pair: 'opus/medium', outcome: 'pass', count: 2 });
  seed(log, { pair: 'sonnet/high', outcome: 'model-fail', count: 1 });
  const result = pick(log);
  assert.equal(`${result.model}/${result.effort}`, 'opus/medium');
  assert.equal(result.samples, 3);
});

test('the lowest good pair wins over a dearer good pair', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 3 });
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 2 });
  seed(log, { pair: 'sonnet/medium', outcome: 'model-fail', count: 1 });
  const result = pick(log);
  assert.equal(`${result.model}/${result.effort}`, 'sonnet/high');
});

test('the lowest rung has no step lower', () => {
  const log = newLog();
  seed(log, { pair: 'haiku/low', outcome: 'pass', count: 2 });
  const result = pick(log);
  assert.equal(`${result.model}/${result.effort}`, 'haiku/low');
});

test('fallback: no data at kind+domain+band uses kind+band, and one pass there is skipped', () => {
  const log = newLog();
  seed(log, { domain: 'data', pair: 'opus/high', outcome: 'pass', count: 2 });
  seed(log, { domain: 'backend', pair: 'haiku/low', outcome: 'pass' });
  const result = pick(log);
  assert.equal(result.basis, 'kind+band');
  assert.equal(`${result.model}/${result.effort}`, 'opus/medium');
  assert.equal(result.samples, 3);
});

test('the specific level wins when it holds 2 outcomes', () => {
  const log = newLog();
  seed(log, { domain: 'data', pair: 'haiku/low', outcome: 'pass', count: 5 });
  seed(log, { domain: 'backend', pair: 'opus/xhigh', outcome: 'pass', count: 2 });
  const result = pick(log);
  assert.equal(result.basis, 'kind+domain+band');
  assert.equal(`${result.model}/${result.effort}`, 'opus/high');
});

test('fallback: a task of another band uses the kind level', () => {
  const log = newLog();
  seed(log, { domain: 'docs', band: 1, pair: 'sonnet/medium', outcome: 'pass', count: 2 });
  seed(log, { kind: 'Find a file or a fact', pair: 'opus/xhigh', outcome: 'pass', count: 4 });
  const result = pick(log, BUILD, 'security', 3);
  assert.equal(result.basis, 'kind');
  assert.equal(`${result.model}/${result.effort}`, 'haiku/medium');
});

test('a second level is only used when the first is empty of counted outcomes', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'brief-fail', count: 4 });
  seed(log, { domain: 'data', pair: 'opus/high', outcome: 'pass', count: 2 });
  assert.equal(pick(log).basis, 'kind+band');
});

test('Check the finished work never steps below its pair', () => {
  const log = newLog();
  seed(log, { kind: CHECK, pair: 'opus/medium', outcome: 'pass', count: 3 });
  const checker = pick(log, CHECK);
  assert.equal(`${checker.model}/${checker.effort}`, 'opus/medium');
  seed(log, { kind: BUILD, pair: 'opus/medium', outcome: 'pass', count: 3 });
  const build = pick(log);
  assert.equal(`${build.model}/${build.effort}`, 'sonnet/high');
});

test('Check the finished work keeps a good pair above its default', () => {
  const log = newLog();
  seed(log, { kind: CHECK, pair: 'opus/high', outcome: 'pass', count: 2 });
  const checker = pick(log, CHECK);
  assert.equal(`${checker.model}/${checker.effort}`, 'opus/high');
});

test('a too-weak pair sends the pick one step above its highest too-weak pair', () => {
  const log = newLog();
  seed(log, { pair: 'haiku/medium', outcome: 'model-fail', count: 1 });
  seed(log, { pair: 'sonnet/medium', outcome: 'model-fail', count: 1 });
  seed(log, { pair: 'sonnet/medium', outcome: 'pass', count: 1 });
  const result = pick(log);
  assert.equal(`${result.model}/${result.effort}`, 'sonnet/high');
  assert.equal(result.basis, 'kind+domain+band');
  assert.equal(result.samples, 3);
});

test('stepping up caps at opus/xhigh', () => {
  const log = newLog();
  seed(log, { pair: 'opus/xhigh', outcome: 'model-fail', count: 2 });
  const result = pick(log);
  assert.equal(`${result.model}/${result.effort}`, 'opus/xhigh');
});

test('a too-weak pair above the default still sets the start', () => {
  const log = newLog();
  seed(log, { kind: 'Find a file or a fact', pair: 'sonnet/medium', outcome: 'model-fail', count: 2 });
  const result = pick(log, 'Find a file or a fact');
  assert.equal(`${result.model}/${result.effort}`, 'sonnet/high');
});

test('brief-fail and env-fail never count for or against a pair', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 2 });
  seed(log, { pair: 'sonnet/high', outcome: 'brief-fail', count: 5 });
  seed(log, { pair: 'sonnet/high', outcome: 'env-fail', count: 3 });
  seed(log, { pair: 'sonnet/medium', outcome: 'brief-fail', count: 4 });
  const result = pick(log);
  assert.equal(`${result.model}/${result.effort}`, 'sonnet/medium');
  assert.equal(result.samples, 2);
});

test('only brief-fail and env-fail lines give the Route default', () => {
  const log = newLog();
  seed(log, { pair: 'haiku/low', outcome: 'brief-fail', count: 3 });
  seed(log, { pair: 'haiku/low', outcome: 'env-fail', count: 3 });
  assert.deepEqual(pick(log), { model: 'sonnet', effort: 'high', basis: 'route default', samples: 0, avgTokens: null, split: false });
});

test('lines older than 90 days are ignored and lines of 89 days count', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 4, daysAgo: 91 });
  assert.equal(pick(log).basis, 'route default');
  seed(log, { pair: 'opus/medium', outcome: 'pass', count: 2, daysAgo: 89 });
  const result = pick(log);
  assert.equal(result.basis, 'kind+domain+band');
  assert.equal(`${result.model}/${result.effort}`, 'sonnet/high');
  assert.equal(result.samples, 2);
});

test('avgTokens is the mean of the pair and split needs more than 100000', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'pass', tokens: 60000 });
  seed(log, { pair: 'sonnet/high', outcome: 'pass', tokens: 140000 });
  seed(log, { pair: 'sonnet/medium', outcome: 'model-fail', tokens: 999999 });
  const exact = pick(log);
  assert.equal(`${exact.model}/${exact.effort}`, 'sonnet/high');
  assert.equal(exact.avgTokens, 100000);
  assert.equal(exact.split, false);
  seed(log, { pair: 'sonnet/high', outcome: 'pass', tokens: 160000 });
  const over = pick(log);
  assert.equal(over.avgTokens, 120000);
  assert.equal(over.split, true);
});

test('avgTokens ignores other pairs of the level', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass', count: 2, tokens: 50000 });
  seed(log, { pair: 'opus/medium', outcome: 'model-fail', count: 2, tokens: 400000 });
  const result = pick(log);
  assert.equal(`${result.model}/${result.effort}`, 'opus/high');
  assert.equal(result.avgTokens, 50000);
  assert.equal(result.split, false);
});

test('a level that names no good and no too-weak pair falls through to the coarser level', () => {
  const log = newLog();
  seed(log, { domain: 'data', pair: 'haiku/low', outcome: 'pass', count: 5 });
  seed(log, { domain: 'frontend', pair: 'sonnet/high', outcome: 'pass' });
  seed(log, { domain: 'frontend', pair: 'opus/high', outcome: 'pass' });
  const result = pick(log, BUILD, 'frontend', 2);
  assert.equal(result.basis, 'kind+band');
  assert.equal(`${result.model}/${result.effort}`, 'haiku/low');
  assert.equal(result.samples, 7);
});

test('a truncated log line is skipped with one warning naming its line', () => {
  const log = newLog();
  seed(log, { pair: 'opus/high', outcome: 'pass' });
  fs.appendFileSync(log, '{"date":"2026-11\n');
  seed(log, { pair: 'opus/high', outcome: 'pass' });
  const result = run(log, 'pick', BUILD, 'backend', '2');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).samples, 2);
  assert.equal(result.stderr.trim().split('\n').length, 1);
  assert.match(result.stderr, /line 2/);
});

test('avgTokens counts the passes of the pair and not its model-fails', () => {
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 2, tokens: 50000 });
  seed(log, { pair: 'sonnet/high', outcome: 'model-fail', tokens: 900000 });
  const result = pick(log);
  assert.equal(result.avgTokens, 50000);
  assert.equal(result.split, false);
});

test('record without tokens omits the field and pick leaves that line out of avgTokens', () => {
  const log = newLog();
  assert.equal(run(log, 'record', ...recordArgs({ tokens: null })).status, 0);
  const [line] = fs.readFileSync(log, 'utf8').trimEnd().split('\n').map((text) => JSON.parse(text));
  assert.equal('tokens' in line, false);
  assert.equal(run(log, 'record', ...recordArgs({ tokens: null })).status, 0);
  assert.deepEqual(pick(log, BUILD, 'frontend', 1).avgTokens, null);
  assert.equal(run(log, 'record', ...recordArgs({ tokens: '40000' })).status, 0);
  assert.equal(pick(log, BUILD, 'frontend', 1).avgTokens, 40000);
});

test('one model-fail at the default makes the next pick one step higher', () => {
  const log = newLog();
  seed(log, { domain: 'frontend', pair: 'sonnet/high', outcome: 'model-fail' });
  const chosen = pick(log, BUILD, 'frontend', 2);
  assert.deepEqual([chosen.model, chosen.effort, chosen.basis, chosen.samples], ['opus', 'medium', 'kind+domain+band', 1]);
});

test('a log line that is JSON but not an entry is skipped with a warning', () => {
  const log = newLog();
  seed(log, { pair: 'haiku/medium', outcome: 'pass', count: 2 });
  fs.appendFileSync(log, 'null\n42\n');
  const result = run(log, 'pick', BUILD, 'backend', '2');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /line 3/);
  assert.equal(JSON.parse(result.stdout).effort, 'low');
});
