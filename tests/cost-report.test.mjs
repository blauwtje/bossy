import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir, writeFiles } from './harness.mjs';

const SCRIPT = path.join(REPOSITORY_ROOT, 'scripts/cost-report.mjs');

const run = (costs, passes = costs.map(() => true)) => costs.map((costUsd, index) => ({
  costUsd,
  passed: passes[index],
  graders: [{ name: 'hidden', passed: passes[index] }, { name: 'tests', passed: true }]
}));

const aggregate = (cases) => JSON.stringify({
  cases: cases.map(({ name, with: withRuns = [], without = [] }) => ({ name, arms: { with: withRuns, without } }))
});

function report(...files) {
  const root = tempDir('cost-report-');
  const names = files.map((text, index) => `result-${index}.json`);
  writeFiles(root, Object.fromEntries(files.map((text, index) => [names[index], text])));
  return spawnSync(process.execPath, [SCRIPT, ...names.map((name) => path.join(root, name))], { encoding: 'utf8' });
}

const pair = (bare, bossy, barePasses, bossyPasses) => aggregate([
  { name: 'small-rename', without: run(bare, barePasses) },
  { name: 'small-rename-orchestrate', with: run(bossy, bossyPasses) }
]);

test('a bossy mean at 0.8x bare with equal passes is MET and exits 0', () => {
  const result = report(pair([1, 1, 1], [0.8, 0.8, 0.8]));
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^MET$/m);
  assert.doesNotMatch(result.stdout, /NOT MET/);
});

test('the report lists case, arm, runs, mean, min, max and grader passes', () => {
  const result = report(pair([1, 2, 3], [0.5, 1, 1.5]));
  assert.match(result.stdout, /small-rename\s+bare\s+runs=3\s+mean=\$2\.0000\s+min=\$1\.0000\s+max=\$3\.0000\s+hidden=3\/3\s+tests=3\/3/);
  assert.match(result.stdout, /small-rename\s+bossy\s+runs=3\s+mean=\$1\.0000\s+min=\$0\.5000\s+max=\$1\.5000\s+hidden=3\/3\s+tests=3\/3/);
});

test('a bossy mean above 0.8x bare is NOT MET, exits 1 and names the case', () => {
  const result = report(pair([1, 1, 1], [0.9, 0.9, 0.9]));
  assert.equal(result.status, 1);
  assert.match(result.stdout, /^NOT MET$/m);
  assert.match(result.stdout, /small-rename: bossy mean \$0\.9000 is above 0\.8 x bare mean \$1\.0000/);
});

test('a gap inside the spread is NOT MET even when the mean meets 0.8x', () => {
  const result = report(pair([0.6, 1.2, 1.2], [0.2, 0.2, 0.7]));
  assert.equal(result.status, 1);
  assert.match(result.stdout, /small-rename: bossy max \$0\.7000 reaches bare min \$0\.6000, so the gap is inside the spread/);
});

test('a grader that passes in fewer bossy runs than bare runs is NOT MET', () => {
  const result = report(pair([1, 1, 1], [0.1, 0.1, 0.1], [true, true, true], [true, false, true]));
  assert.equal(result.status, 1);
  assert.match(result.stdout, /small-rename: grader hidden passes 2 of 3 bossy runs against 3 of 3 bare runs/);
});

test('a grader that passes more often in bossy runs than in bare runs is MET', () => {
  const result = report(pair([1, 1, 1], [0.1, 0.1, 0.1], [true, false, true], [true, true, true]));
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^MET$/m);
});

test('one failing case among several makes the whole report NOT MET and names only that case', () => {
  const result = report(aggregate([
    { name: 'a', without: run([1]) },
    { name: 'a-orchestrate', with: run([0.5]) },
    { name: 'b', without: run([1]) },
    { name: 'b-orchestrate', with: run([1.5]) }
  ]));
  assert.equal(result.status, 1);
  assert.match(result.stdout, /^b: bossy mean/m);
  assert.doesNotMatch(result.stdout, /^a: /m);
});

test('a case with no orchestrate sibling is NOT MET and names the missing side', () => {
  const result = report(aggregate([{ name: 'small-rename', without: run([1]) }]));
  assert.equal(result.status, 1);
  assert.match(result.stdout, /small-rename: no bossy runs \(case small-rename-orchestrate, arm with\)/);
});

test('an orchestrate case with no bare case is NOT MET and names the missing side', () => {
  const result = report(aggregate([{ name: 'small-rename-orchestrate', with: run([1]) }]));
  assert.equal(result.status, 1);
  assert.match(result.stdout, /small-rename: no bare runs \(case small-rename, arm without\)/);
});

test('runs of the same case in several files are pooled', () => {
  const result = report(pair([1], [0.5]), pair([3], [0.5]));
  assert.equal(result.status, 0);
  assert.match(result.stdout, /small-rename\s+bare\s+runs=2\s+mean=\$2\.0000/);
});

test('no argument and an unreadable file fail with a message', () => {
  const none = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
  assert.notEqual(none.status, 0);
  assert.match(none.stderr, /usage: node scripts\/cost-report\.mjs/);
  const missing = spawnSync(process.execPath, [SCRIPT, path.join(tempDir('cost-report-'), 'nope.json')], { encoding: 'utf8' });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /nope\.json/);
});

test('a result file with no cases fails instead of printing MET', () => {
  const result = report('{}');
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stdout, /^MET$/m);
});
