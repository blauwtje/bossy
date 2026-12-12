import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT } from './harness.mjs';
import { newLog, scriptRunner } from './route-memory-helpers.mjs';

const run = scriptRunner('scripts/route-memory.mjs');
const FIXTURE = path.join(REPOSITORY_ROOT, 'tests/fixtures/route-memory/outcomes.jsonl');

function report(source = FIXTURE) {
  const log = newLog();
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.copyFileSync(source, log);
  const result = run(log, 'report');
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim().split('\n').map((line) => line.split(/\s{2,}/));
}

test('report prints pass rate and cost per ISO week and model', () => {
  const [header, ...rows] = report();
  assert.deepEqual(header, ['week', 'model', 'runs', 'pass rate', 'cost (n)']);
  assert.deepEqual(rows, [
    ['2026-W49', 'sonnet', '3', '2 of 3 (67%)', '$2.00 (2)'],
    ['2026-W50', 'opus', '2', '1 of 2 (50%)', '$0.50 (1)'],
    ['2026-W53', 'opus', '1', '1 of 1 (100%)', 'no cost data (0)']
  ]);
});

test('report on a missing log says there are no entries', () => {
  const result = run(newLog(), 'report');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /no entries/);
});

test('report shows accepted-risk under its own name and never as a pass', () => {
  const source = path.join(newLog(), '..', 'accepted-risk.jsonl');
  fs.mkdirSync(path.dirname(source), { recursive: true });
  const entry = (outcome) => JSON.stringify({ date: '2026-12-01', model: 'opus', effort: 'high', outcome });
  fs.writeFileSync(source, [entry('pass'), entry('accepted-risk')].join('\n') + '\n');
  const [, row] = report(source);
  assert.deepEqual(row.slice(2, 4), ['2', '1 of 2 (50%), 1 accepted-risk']);
});
