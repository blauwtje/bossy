import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import process from 'node:process';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';
import { BUILD, isoDay, newLog, scriptRunner } from './route-memory-helpers.mjs';

const run = scriptRunner('scripts/route-memory.mjs');

const readLines = (file) => fs.readFileSync(file, 'utf8').trimEnd().split('\n').map((text) => JSON.parse(text));

const recordArgs = (changes = {}) => Object.entries({
  kind: BUILD, domain: 'frontend', band: '1', model: 'sonnet', effort: 'high', outcome: 'pass', tokens: '21000', ...changes
}).filter(([, value]) => value !== null).flatMap(([key, value]) => [`--${key}`, value]);

function transcript(...lines) {
  const file = path.join(tempDir('route-memory-usage-'), 'worker.jsonl');
  fs.writeFileSync(file, lines.join('\n'));
  return file;
}

const turn = (id, usage, model = 'claude-opus-5-1') => JSON.stringify({ message: { id, model, usage } });
const effortBlob = (effort) => JSON.stringify({ type: 'api-request-blob', message: { output_config: { effort } } });

test('record appends one JSON line per call, creates the folder and omits tokens when none are given', () => {
  const log = newLog();
  assert.equal(run(log, 'record', ...recordArgs()).status, 0);
  assert.equal(run(log, 'record', ...recordArgs({ domain: 'security', outcome: 'model-fail', cause: 'missed the injection' })).status, 0);
  assert.equal(run(log, 'record', ...recordArgs({ tokens: null })).status, 0);
  const lines = readLines(log);
  assert.equal(lines.length, 3);
  assert.deepEqual(lines[0], {
    date: isoDay(0), kind: BUILD, domain: 'frontend', band: 1, model: 'sonnet', effort: 'high', outcome: 'pass', cause: '', tokens: 21000
  });
  assert.equal(lines[1].cause, 'missed the injection');
  assert.equal(lines[1].domain, 'security');
  assert.equal('tokens' in lines[2], false);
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
  'a judgment other than yes or no': [{ judgment: 'No' }, /judgment No/],
  'a proof outside the list': [{ proof: 'FULL' }, /proof FULL/],
  'a model-fail with no cause': [{ outcome: 'model-fail' }, /model-fail needs a cause/],
  'a brief-fail with a blank cause': [{ outcome: 'brief-fail', cause: '  ' }, /brief-fail needs a cause/],
  'an accepted-risk with no cause': [{ outcome: 'accepted-risk' }, /accepted-risk needs a cause/],
  'tokens that are no number': [{ tokens: '12k' }, /tokens 12k/],
  'tokens of 0': [{ tokens: '0' }, /tokens 0/],
  'no model without --usage': [{ model: null }, /model/]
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

test('record stores an accepted-risk outcome with its cause', () => {
  const log = newLog();
  assert.equal(run(log, 'record', ...recordArgs({ outcome: 'accepted-risk', cause: 'shipped with one flaky test' })).status, 0);
  assert.deepEqual([readLines(log)[0].outcome, readLines(log)[0].cause], ['accepted-risk', 'shipped with one flaky test']);
});

test('record stores --rule R1 to R6 and rejects R0, R7, r1 and empty (Decision 14)', () => {
  const log = newLog();
  for (const rule of ['R1', 'R6']) assert.equal(run(log, 'record', ...recordArgs({ rule })).status, 0);
  assert.deepEqual(readLines(log).map((line) => line.rule), ['R1', 'R6']);
  for (const rule of ['R0', 'R7', 'r1', '']) {
    const result = run(log, 'record', ...recordArgs({ rule }));
    assert.equal(result.status, 1);
    assert.match(result.stderr, /rule/);
  }
  assert.equal(readLines(log).length, 2);
});

test('record stores --judgment and --proof when given', () => {
  const log = newLog();
  assert.equal(run(log, 'record', ...recordArgs({ judgment: 'no', proof: 'full' })).status, 0);
  assert.deepEqual([readLines(log)[0].judgment, readLines(log)[0].proof], ['no', 'full']);
});

test('record accepts a run the user asked at fable and max, though pick never ranks it', () => {
  const log = newLog();
  assert.equal(run(log, 'record', ...recordArgs({ model: 'fable', effort: 'max' })).status, 0);
  assert.equal(readLines(log)[0].model, 'fable');
});

test('record --usage stores the cost of each message once, and a --model or --effort flag wins over the transcript', () => {
  const log = newLog();
  const first = { input_tokens: 10, cache_creation_input_tokens: 200, cache_read_input_tokens: 1000, output_tokens: 50 };
  const second = { input_tokens: 4, cache_read_input_tokens: 3000, output_tokens: 300 };
  const usage = transcript(turn('msg_1', first), turn('msg_1', first), turn('msg_2', second), effortBlob('high'), JSON.stringify({ type: 'user' }));
  assert.equal(run(log, 'record', ...recordArgs({ model: 'haiku', effort: 'low', usage })).status, 0);
  const [line] = readLines(log);
  assert.ok(Math.abs(line.cost - 0.0002414) < 1e-12);
  assert.deepEqual([line.model, line.effort], ['haiku', 'low']);
});

test('record --usage stores turns as the count of unique message ids', () => {
  const log = newLog();
  const usage = transcript(turn('msg_1', { input_tokens: 1 }), turn('msg_1', { input_tokens: 1 }), turn('msg_2', { input_tokens: 1 }), effortBlob('high'), turn('msg_3', { input_tokens: 1 }));
  assert.equal(run(log, 'record', ...recordArgs({ usage })).status, 0);
  assert.equal(readLines(log)[0].turns, 3);
});

test('record --usage without --model and --effort takes the family of the last message model and the last effort', () => {
  const log = newLog();
  const usage = transcript(turn('msg_1', { input_tokens: 1000000 }, 'claude-haiku-4-5'), effortBlob('low'), turn('msg_2', { input_tokens: 1000000 }, 'claude-sonnet-5'), effortBlob('medium'));
  assert.equal(run(log, 'record', ...recordArgs({ model: null, effort: null, usage })).status, 0);
  const [line] = readLines(log);
  assert.deepEqual([line.model, line.effort], ['sonnet', 'medium']);
  assert.ok(Math.abs(line.cost - 4) < 1e-12);
});

test('record --usage with no model or effort in the transcript and no flag names the field and the file', () => {
  const log = newLog();
  const usage = transcript(JSON.stringify({ message: { id: 'msg_1', usage: { input_tokens: 1 } } }));
  const result = run(log, 'record', ...recordArgs({ model: null, usage }));
  assert.notEqual(result.status, 0);
  assert.ok(result.stderr.includes('model') && result.stderr.includes(usage), result.stderr);
  assert.equal(fs.existsSync(log), false);
});

test('record --usage with no effort in the transcript and no flag stores the Route default effort of the kind and says so', () => {
  const log = newLog();
  const usage = transcript(turn('msg_1', { input_tokens: 1 }, 'claude-haiku-4-5'));
  const result = run(log, 'record', ...recordArgs({ model: null, effort: null, usage }));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /effort is not in usage file .+; stored high, the Route default of "Build a task, or write a skill, agent or doc"/);
  assert.deepEqual([readLines(log)[0].model, readLines(log)[0].effort], ['haiku', 'high']);
});

test('record --usage reads the family from Bedrock and Vertex model ids', () => {
  const log = newLog();
  for (const model of ['us.anthropic.claude-sonnet-5-5-v1:0', 'anthropic.claude-haiku-5-5', 'claude-opus-5-5@20261201']) {
    assert.equal(run(log, 'record', ...recordArgs({ model: null, usage: transcript(turn('msg_1', { input_tokens: 1 }, model), effortBlob('low')) })).status, 0);
  }
  assert.deepEqual(readLines(log).map((line) => line.model), ['sonnet', 'haiku', 'opus']);
});

test('records written at the same time each land as one whole line', async () => {
  const log = newLog();
  const script = path.join(REPOSITORY_ROOT, 'scripts/route-memory.mjs');
  const cause = 'x'.repeat(20000);
  const runs = Array.from({ length: 12 }, () => new Promise((resolve) => {
    const child = spawn(process.execPath, [script, 'record', ...recordArgs({ outcome: 'model-fail', cause })], { env: { ...process.env, BOSSY_ROUTE_MEMORY: log }, stdio: 'ignore' });
    child.on('exit', resolve);
  }));
  assert.deepEqual(await Promise.all(runs), Array(12).fill(0));
  const lines = readLines(log);
  assert.equal(lines.length, 12);
  assert.ok(lines.every((line) => line.cause === cause));
  assert.equal(fs.existsSync(log + '.lock'), false);
});

test('record --usage skips a transcript line that is cut off with one warning naming the file and line, and counts each message without an id', () => {
  const log = newLog();
  const usage = transcript(turn(undefined, { input_tokens: 100000 }), turn(undefined, { input_tokens: 100000 }), '{"message":{"id":"msg_2","usa', '');
  const result = run(log, 'record', ...recordArgs({ model: 'haiku', effort: 'low', usage }));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, `${usage} line 3 is not JSON and is skipped\n`);
  assert.ok(Math.abs(readLines(log)[0].cost - 0.02) < 1e-12);
});

test('record --usage without --tokens stores the largest context size of any message even when a smaller one follows, and --tokens wins, and all-zero usage stores none', () => {
  const log = newLog();
  const usage = transcript(turn('msg_1', { input_tokens: 7, cache_read_input_tokens: 50000 }), turn('msg_2', { input_tokens: 30, cache_creation_input_tokens: 400, cache_read_input_tokens: 90000, output_tokens: 999 }), turn('msg_4', { input_tokens: 18000, output_tokens: 400 }));
  assert.equal(run(log, 'record', ...recordArgs({ tokens: null, usage })).status, 0);
  assert.equal(run(log, 'record', ...recordArgs({ tokens: '21000', usage })).status, 0);
  assert.equal(run(log, 'record', ...recordArgs({ tokens: null, usage: transcript(turn('msg_3', { input_tokens: 0, output_tokens: 5 })) })).status, 0);
  assert.deepEqual(readLines(log).map((line) => line.tokens), [90430, 21000, undefined]);
});

test('record --usage prices 1h cache writes and Haiku >100k context separately', () => {
  const log = newLog();
  const sonnet1h = {
    input_tokens: 0,
    cache_creation_input_tokens: 1000000,
    cache_creation: { ephemeral_5m_input_tokens: 250000, ephemeral_1h_input_tokens: 750000 },
    cache_read_input_tokens: 0,
    output_tokens: 0
  };
  const haikuLong = {
    input_tokens: 100001,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
    output_tokens: 100000
  };
  assert.equal(run(log, 'record', ...recordArgs({ model: 'sonnet', effort: 'medium', usage: transcript(turn('msg_1', sonnet1h)) })).status, 0);
  assert.equal(run(log, 'record', ...recordArgs({ model: 'haiku', effort: 'high', usage: transcript(turn('msg_2', haikuLong)) })).status, 0);
  const [sonnetLine, haikuLine] = readLines(log);
  assert.ok(Math.abs(sonnetLine.cost - 3.625) < 1e-12, `expected 3.625, got ${sonnetLine.cost}`);
  assert.ok(Math.abs(haikuLine.cost - 0.3000005) < 1e-12, `expected 0.3000005, got ${haikuLine.cost}`);
});

test('record --usage names the file when it is missing or holds no usage lines', () => {
  const log = newLog();
  const missing = path.join(tempDir('route-memory-usage-'), 'missing.jsonl');
  const empty = transcript(JSON.stringify({ type: 'user' }));
  for (const usage of [missing, empty]) {
    const result = run(log, 'record', ...recordArgs({ usage }));
    assert.notEqual(result.status, 0);
    assert.ok(result.stderr.includes(usage), result.stderr);
  }
  assert.equal(fs.existsSync(log), false);
});
