import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const SCRIPT = path.join(REPOSITORY_ROOT, 'scripts/route-memory.mjs');
const BUILD = 'Build a harder or longer task';
const CHECK = 'Check the finished work';
const FIND = 'Find a file or a fact';
const DAY = 86400000;

const newLog = () => path.join(tempDir('route-memory-'), 'nested', 'outcomes.jsonl');
const isoDay = (daysAgo) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);
const readLines = (file) => fs.readFileSync(file, 'utf8').trimEnd().split('\n').map((text) => JSON.parse(text));

function run(log, ...args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, EXO_ROUTE_MEMORY: log } });
}

function runWithOrchestrator(change, ...args) {
  const root = tempDir('route-memory-root-');
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  fs.mkdirSync(path.join(root, 'agents'));
  for (const file of ['scripts/route-memory.mjs', 'scripts/lib/root.mjs']) fs.copyFileSync(path.join(REPOSITORY_ROOT, file), path.join(root, file));
  fs.writeFileSync(path.join(root, 'agents/orchestrator.md'), change(fs.readFileSync(path.join(REPOSITORY_ROOT, 'agents/orchestrator.md'), 'utf8')));
  return spawnSync(process.execPath, [path.join(root, 'scripts/route-memory.mjs'), ...args], { encoding: 'utf8', env: { ...process.env, EXO_ROUTE_MEMORY: newLog() } });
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
  'a model-fail with no cause': [{ outcome: 'model-fail' }, /model-fail needs a cause/],
  'a brief-fail with a blank cause': [{ outcome: 'brief-fail', cause: '  ' }, /brief-fail needs a cause/],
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

test('record accepts a run the user asked at fable and max, though pick never ranks it', () => {
  const log = newLog();
  assert.equal(run(log, 'record', ...recordArgs({ model: 'fable', effort: 'max' })).status, 0);
  assert.equal(readLines(log)[0].model, 'fable');
});

test('pick rejects a kind, a domain and a band outside the lists, naming them', () => {
  const log = newLog();
  for (const [args, pattern] of [[['Build a clear task', 'backend', '1'], /Build a clear task/], [[BUILD, 'devops', '1'], /devops/], [[BUILD, 'backend', '7'], /band 7/]]) {
    const result = run(log, 'pick', ...args);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, pattern);
  }
});

test('the Route table is read from a file with CRLF line ends and trailing spaces', () => {
  const result = runWithOrchestrator((text) => text.replace(/^(## Route|\|.*\|)$/gm, '$1  ').replaceAll('\n', '\r\n'), 'pick', BUILD, 'backend', '2');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'sonnet high');
});

test('the domains are the list under ## Route of the orchestrator', () => {
  const change = (text) => text.replace('docs or other, listed', 'docs or mobile, listed');
  assert.equal(runWithOrchestrator(change, 'pick', BUILD, 'mobile', '2').stdout.trim(), 'sonnet high');
  assert.match(runWithOrchestrator(change, 'pick', BUILD, 'other', '2').stderr, /domain other is not one of: .*mobile/);
});

test('the ladder is the steps listed under ## Escalate of the orchestrator', () => {
  const text = fs.readFileSync(path.join(REPOSITORY_ROOT, 'agents/orchestrator.md'), 'utf8');
  const steps = text.match(/The steps run ([^.]+)\./)[1].split(/, | or |, and /).map((step) => step.replace('/', ' '));
  assert.equal(steps.length, 7);
  steps.forEach((step, index) => {
    const log = newLog();
    seed(log, { pair: step.replace(' ', '/'), outcome: 'model-fail' });
    assert.equal(pick(log), steps[Math.min(index + 1, steps.length - 1)]);
  });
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
  for (const [changes, field] of [[{ model: null }, 'model'], [{ effort: null }, 'effort']]) {
    const result = run(log, 'record', ...recordArgs({ ...changes, usage }));
    assert.notEqual(result.status, 0);
    assert.ok(result.stderr.includes(field) && result.stderr.includes(usage), result.stderr);
  }
  assert.equal(fs.existsSync(log), false);
});

test('record --usage skips a transcript line that is cut off and counts each message without an id', () => {
  const log = newLog();
  const usage = transcript(turn(undefined, { input_tokens: 1000000 }), turn(undefined, { input_tokens: 1000000 }), '{"message":{"id":"msg_2","usa');
  const result = run(log, 'record', ...recordArgs({ model: 'haiku', effort: 'low', usage }));
  assert.equal(result.status, 0, result.stderr);
  assert.ok(Math.abs(readLines(log)[0].cost - 0.2) < 1e-12);
});

test('record --usage without --tokens stores the context size of the last message, and --tokens wins, and all-zero usage stores none', () => {
  const log = newLog();
  const usage = transcript(turn('msg_1', { input_tokens: 7, cache_read_input_tokens: 50000 }), turn('msg_2', { input_tokens: 30, cache_creation_input_tokens: 400, cache_read_input_tokens: 90000, output_tokens: 999 }));
  assert.equal(run(log, 'record', ...recordArgs({ tokens: null, usage })).status, 0);
  assert.equal(run(log, 'record', ...recordArgs({ tokens: '21000', usage })).status, 0);
  assert.equal(run(log, 'record', ...recordArgs({ tokens: null, usage: transcript(turn('msg_3', { input_tokens: 0, output_tokens: 5 })) })).status, 0);
  assert.deepEqual(readLines(log).map((line) => line.tokens), [90430, 21000, undefined]);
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

const at = (pair, outcome, more = {}) => ({ pair, outcome, ...more });
const UP = { count: 2 };

const PICKS = {
  'an empty log prints the Route default of the kind, as one line': [[[], 'sonnet high'], [[], 'haiku medium', [FIND]]],
  'lines whose pair is off the ladder are skipped': [
    [[at('opus/max', 'pass', { count: 3 }), at('fable/high', 'model-fail', { count: 3 })], 'sonnet high'],
    [[at('opus/high', 'pass', UP)], 'opus medium']
  ],
  '2 passes make a pair good and the pick steps one lower to explore': [[[at('opus/medium', 'pass', UP)], 'sonnet high']],
  '1 pass is not enough': [[[at('opus/xhigh', 'pass')], 'sonnet high']],
  '2 passes on two different pairs make no pair good': [[[at('opus/xhigh', 'pass'), at('haiku/low', 'pass')], 'sonnet high']],
  'a pair with 2 passes and 2 model-fails is not good': [[[at('opus/high', 'pass', UP), at('opus/high', 'model-fail', UP)], 'opus xhigh']],
  'the lower step is skipped when that pair is too-weak': [[[at('opus/medium', 'pass', UP), at('sonnet/high', 'model-fail')], 'opus medium']],
  'a lower pair with 1 pass is still explored': [[[at('opus/high', 'pass', UP), at('opus/medium', 'pass')], 'opus medium']],
  'the lowest rung has no step lower': [[[at('haiku/low', 'pass', UP)], 'haiku low']],
  'cost per pass ranks above the ladder, so more tokens at a lower cost wins': [
    [[at('opus/high', 'pass', { ...UP, tokens: 90000, cost: 0.1 }), at('sonnet/high', 'pass', { ...UP, tokens: 20000, cost: 0.5 }), at('opus/medium', 'model-fail')], 'opus high']
  ],
  'split follows the mean tokens, whatever the cost': [[[at('opus/high', 'pass', { ...UP, tokens: 150000, cost: 0.01 }), at('opus/medium', 'model-fail')], 'opus high split']],
  'a dearer rung that is cheaper per pass beats a lower good pair': [
    [[at('sonnet/high', 'pass', { ...UP, tokens: 100000, cost: 0.4 }), at('opus/medium', 'pass', { ...UP, cost: 0.2 })], 'opus medium']
  ],
  'the same cost per pass keeps the lower rung': [
    [[at('sonnet/high', 'pass', { ...UP, cost: 0.2 }), at('opus/high', 'pass', { ...UP, cost: 0.2 }), at('sonnet/medium', 'model-fail')], 'sonnet high']
  ],
  'model-fail cost counts in the cost per pass': [
    [[at('sonnet/high', 'pass', { count: 3, cost: 0.01 }), at('sonnet/high', 'model-fail', { ...UP, cost: 0.05 }), at('opus/medium', 'pass', { ...UP, cost: 0.02 })], 'opus medium']
  ],
  'cost per pass divides the cost of every run by the passes only': [
    [[at('sonnet/high', 'pass', { count: 4, cost: 0.01 }), at('sonnet/high', 'model-fail', { cost: 0.01 }), at('opus/medium', 'pass', { ...UP, cost: 0.02 }), at('sonnet/medium', 'model-fail')], 'sonnet high']
  ],
  'an attempt without cost takes the mean of the pair': [
    [[at('sonnet/high', 'pass', { ...UP, cost: 0.04 }), at('sonnet/high', 'pass', { tokens: 0 }), at('opus/medium', 'pass', { ...UP, cost: 0.03 })], 'opus medium']
  ],
  'one good pair without cost makes the ranking fall back to ladder order': [
    [[at('haiku/medium', 'pass', { ...UP, tokens: 0 }), at('opus/xhigh', 'pass', { ...UP, cost: 50 })], 'haiku low']
  ],
  'costs that are all unknown fall back to ladder order': [
    [[at('opus/high', 'pass', { ...UP, tokens: 0 }), at('sonnet/high', 'pass', { ...UP, tokens: 0 }), at('sonnet/medium', 'model-fail')], 'sonnet high']
  ],
  'no good pair at kind+domain+band falls back to kind+band, where one pass is skipped': [
    [[at('opus/high', 'pass', { ...UP, domain: 'data' }), at('haiku/low', 'pass')], 'opus medium']
  ],
  'the specific level wins when it holds a good pair': [[[at('haiku/low', 'pass', { count: 5, domain: 'data' }), at('opus/xhigh', 'pass', UP)], 'opus high']],
  'a task of another band falls back to the kind level': [
    [[at('sonnet/medium', 'pass', { ...UP, domain: 'docs', band: 1 }), at('opus/xhigh', 'pass', { count: 4, kind: FIND })], 'haiku medium', [BUILD, 'security', 3]]
  ],
  'a level with only one-pass pairs or brief-fails falls through to the coarser level': [
    [[at('haiku/low', 'pass', { count: 5, domain: 'data' }), at('sonnet/high', 'pass', { domain: 'frontend' }), at('opus/high', 'pass', { domain: 'frontend' }), at('sonnet/high', 'brief-fail', { count: 4 })], 'haiku low', [BUILD, 'frontend', 2]]
  ],
  'Check the finished work never steps below its pair': [
    [[at('opus/medium', 'pass', { count: 3, kind: CHECK })], 'opus medium', [CHECK]],
    [[at('opus/medium', 'pass', { count: 3 })], 'sonnet high']
  ],
  'Check the finished work keeps a good pair above its default': [[[at('opus/high', 'pass', { ...UP, kind: CHECK })], 'opus high', [CHECK]]],
  'a too-weak pair sends the pick one step above its highest too-weak pair': [
    [[at('haiku/medium', 'model-fail')], 'sonnet medium'],
    [[at('sonnet/medium', 'model-fail'), at('sonnet/medium', 'pass')], 'sonnet high']
  ],
  'stepping up caps at opus/xhigh': [[[at('opus/xhigh', 'model-fail', UP)], 'opus xhigh']],
  'a too-weak pair above the default still sets the start': [[[at('sonnet/medium', 'model-fail', { ...UP, kind: FIND })], 'sonnet high', [FIND]]],
  'brief-fail and env-fail never count for or against a pair': [
    [[at('sonnet/high', 'pass', UP), at('sonnet/high', 'brief-fail', { count: 5, tokens: 900000 }), at('sonnet/high', 'env-fail', { count: 3, tokens: 900000 }), at('sonnet/medium', 'brief-fail', { count: 4 })], 'sonnet medium']
  ],
  'a log with only brief-fail and env-fail lines gives the Route default': [[[at('haiku/low', 'brief-fail', { count: 3 }), at('haiku/low', 'env-fail', { count: 3 })], 'sonnet high']],
  'lines older than 90 days are ignored and lines of 89 days count': [
    [[at('opus/high', 'pass', { count: 4, daysAgo: 91 })], 'sonnet high'],
    [[at('opus/high', 'pass', { ...UP, daysAgo: 89 })], 'opus medium']
  ],
  'split needs a mean of more than 100000 tokens per attempt': [
    [[at('sonnet/high', 'pass', { tokens: 60000 }), at('sonnet/high', 'pass', { tokens: 140000 }), at('sonnet/medium', 'model-fail')], 'sonnet high'],
    [[at('sonnet/high', 'pass', { tokens: 160000 })], 'sonnet high split']
  ],
  'model-fail tokens count in the mean that decides split': [
    [[at('sonnet/high', 'pass', { ...UP, tokens: 50000 }), at('sonnet/high', 'model-fail', { tokens: 900000 }), at('sonnet/medium', 'model-fail')], 'sonnet high split']
  ],
  'a step down with no data of its own takes split from the anchor pair': [
    [[at('opus/high', 'pass', { ...UP, tokens: 150000 }), at('opus/medium', 'pass', { tokens: 0 })], 'opus medium split']
  ]
};

for (const [label, steps] of Object.entries(PICKS)) {
  test(`pick: ${label}`, () => {
    const log = newLog();
    for (const [entries, expected, query = []] of steps) {
      entries.forEach((entry) => seed(log, entry));
      assert.equal(pick(log, ...query), expected);
    }
  });
}

test('pick skips a cut-off line and a JSON line that is no entry, with one warning each naming its line', () => {
  const log = newLog();
  seed(log, at('opus/high', 'pass'));
  fs.appendFileSync(log, '{"date":"2026-11\nnull\n42\n');
  seed(log, at('opus/high', 'pass'));
  const result = run(log, 'pick', BUILD, 'backend', '2');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'opus medium');
  assert.deepEqual(result.stderr.trim().split('\n').map((warning) => warning.match(/line (\d+)/)[1]), ['2', '3', '4']);
});
