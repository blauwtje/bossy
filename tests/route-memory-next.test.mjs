import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILD, newLog, scriptRunner } from './route-memory-helpers.mjs';

const run = scriptRunner('scripts/route-memory.mjs');
const DIAGNOSE = 'Diagnose an unknown failure';
const LADDER = ['haiku/low', 'haiku/medium', 'haiku/high', 'sonnet/medium', 'sonnet/high', 'opus/medium', 'opus/high', 'opus/xhigh'];

function next(pair, outcome, fails, modelFails, kind = BUILD) {
  const [model, effort] = pair.split('/');
  return run(newLog(), 'next', '--kind', kind, '--model', model, '--effort', effort, '--outcome', outcome, '--fails', String(fails), '--model-fails', String(modelFails));
}

function nextLine(...args) {
  const result = next(...args);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

test('a model-fail moves one step up the ladder', () => {
  LADDER.slice(0, -1).forEach((pair, index) => assert.equal(nextLine(pair, 'model-fail', 1, 1), LADDER[index + 1].replace('/', ' ')));
});

test('a model-fail past the top step, at max or on fable is BLOCKED', () => {
  for (const pair of ['opus/xhigh', 'opus/max', 'fable/high']) assert.match(nextLine(pair, 'model-fail', 1, 1), /^BLOCKED/);
});

test('brief-fail and env-fail retry at the same pair', () => {
  assert.equal(nextLine('sonnet/high', 'brief-fail', 1, 0), 'sonnet high');
  assert.equal(nextLine('haiku/low', 'env-fail', 2, 0), 'haiku low');
  assert.equal(nextLine('opus/max', 'brief-fail', 1, 0), 'opus max');
});

test('the second model-fail is BLOCKED', () => {
  assert.match(nextLine('sonnet/medium', 'model-fail', 2, 2), /^BLOCKED/);
  assert.equal(nextLine('sonnet/medium', 'model-fail', 2, 1), 'sonnet high');
});

test('the third failure of any cause is BLOCKED', () => {
  for (const outcome of ['brief-fail', 'env-fail']) assert.match(nextLine('sonnet/high', outcome, 3, 0), /^BLOCKED/);
  assert.match(nextLine('sonnet/high', 'model-fail', 3, 1), /^BLOCKED/);
});

test('an unknown-failure diagnosis moves straight to opus/high after its first model-fail', () => {
  assert.equal(nextLine('sonnet/high', 'model-fail', 1, 1, DIAGNOSE), 'opus high');
  assert.equal(nextLine('haiku/low', 'model-fail', 1, 1, DIAGNOSE), 'opus high');
  assert.equal(nextLine('opus/high', 'model-fail', 1, 1, DIAGNOSE), 'opus xhigh');
  assert.equal(nextLine('sonnet/high', 'brief-fail', 1, 0, DIAGNOSE), 'sonnet high');
});

test('next rejects a pass, counts that do not fit, an unknown kind and a pair off the ladder', () => {
  for (const args of [
    ['sonnet/high', 'pass', 1, 0],
    ['sonnet/high', 'model-fail', 1, 0],
    ['sonnet/high', 'brief-fail', 1, 2],
    ['sonnet/high', 'brief-fail', 0, 0],
    ['sonnet/high', 'brief-fail', 'two', 0],
    ['sonnet/high', 'brief-fail', 1, 0, 'Build a clear task'],
    ['sonnet/low', 'model-fail', 1, 1]
  ]) {
    const result = next(...args);
    assert.equal(result.status, 1, `${args.join(' ')}: ${result.stdout}`);
    assert.notEqual(result.stderr.trim(), '');
  }
});
