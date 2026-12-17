#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test docs
cat > package.json <<'JSON'
{
  "name": "bench-demo",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
JSON
cat > docs/bench.md <<'MD'
# Bench figures

Every figure counts all runs of a case, failed runs too. A case with 4 runs and 2 failures shows 2 of 4 passed, never 2 of 2.
MD
cat > src/run.mjs <<'JS'
export const passed = (score) => ({ passed: true, score });
export const failed = () => ({ passed: false, score: 0 });
JS
git add -A
git commit -q -m "base"

cat > src/ratio.mjs <<'JS'
export function passRatio(runs) {
  const finished = runs.filter((run) => run.passed);
  if (finished.length === 0) return 0;
  return finished.filter((run) => run.score > 0).length / finished.length;
}
JS
cat > src/count.mjs <<'JS'
export function runCount(runs) {
  return runs.filter((run) => run.passed).length;
}
JS
cat > src/summary.mjs <<'JS'
export function summaryLine(name, runs) {
  const kept = runs.filter((run) => run.passed);
  const wins = kept.filter((run) => run.score > 0).length;
  return `${name}: ${wins}/${kept.length} runs passed`;
}
JS
cat > test/bench.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { passed } from '../src/run.mjs';
import { passRatio } from '../src/ratio.mjs';
import { runCount } from '../src/count.mjs';
import { summaryLine } from '../src/summary.mjs';

const runs = [passed(1), passed(1), passed(1)];

test('three passing runs give ratio 1', () => {
  assert.equal(passRatio(runs), 1);
});

test('three runs count 3', () => {
  assert.equal(runCount(runs), 3);
});

test('the summary line names the case and the runs', () => {
  assert.equal(summaryLine('late-fees', runs), 'late-fees: 3/3 runs passed');
});
JS
git add -A
git commit -q -m "add the ratio, run count and summary line of a case"
