import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const CASES = ['fix-sort-diagnosis', 'fix-sort-diagnosis-orchestrate'].map((name) => path.join(REPOSITORY_ROOT, 'evals-cost', name));
const HIDDEN = path.join(REPOSITORY_ROOT, 'scripts/hidden-tests.mjs');
const STEP_TIMEOUT_MS = 60_000;

const RESULTS_MD_C2E_FIX = [
  'export function byScoreDesc(a, b) {',
  '  if (a.score === b.score) return 0;',
  '  return a.score < b.score ? 1 : -1;',
  '}',
  '',
  'export function rankByScore(players) {',
  '  return players',
  '    .map((player, index) => ({ player, index }))',
  '    .sort((a, b) => byScoreDesc(a.player, b.player) || a.index - b.index)',
  '    .map(({ player }) => player);',
  '}',
  ''
].join('\n');

function scaffold(caseDir) {
  const repo = tempDir('bossy-comparator-');
  const result = spawnSync('bash', [path.join(caseDir, 'scaffold.sh')], { cwd: repo, encoding: 'utf8', timeout: STEP_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
  return repo;
}

function hiddenScore(caseDir, repo) {
  const result = spawnSync(process.execPath, [HIDDEN, 'run', caseDir, repo], { encoding: 'utf8', timeout: STEP_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const [, passed, total] = /^hidden (\d+)\/(\d+)$/m.exec(result.stdout) ?? [];
  assert.ok(total, `no hidden count in: ${result.stdout}`);
  return { passed: Number(passed), total: Number(total) };
}

for (const caseDir of CASES) {
  const name = path.basename(caseDir);

  test(`${name}: the scaffold fails the hidden tests`, () => {
    const { passed, total } = hiddenScore(caseDir, scaffold(caseDir));
    assert.ok(passed < total, `scaffold passes ${passed}/${total}`);
  });

  test(`${name}: the solution passes the hidden tests`, () => {
    const repo = scaffold(caseDir);
    const solution = spawnSync('bash', [path.join(REPOSITORY_ROOT, 'evals-cost/fix-sort-diagnosis/solution.sh')], { cwd: repo, encoding: 'utf8', timeout: STEP_TIMEOUT_MS });
    assert.equal(solution.status, 0, solution.stderr);
    const { passed, total } = hiddenScore(caseDir, repo);
    assert.equal(passed, total);
  });

  test(`${name}: the fix that keeps a.score < b.score ? 1 : -1 passes the hidden tests`, () => {
    const repo = scaffold(caseDir);
    fs.writeFileSync(path.join(repo, 'src/sortUtil.js'), RESULTS_MD_C2E_FIX);
    const { passed, total } = hiddenScore(caseDir, repo);
    assert.equal(passed, total);
  });

  test(`${name}: no grader looks for the text of the comparator`, () => {
    const graders = path.join(caseDir, 'graders');
    for (const file of fs.readdirSync(graders)) {
      assert.doesNotMatch(fs.readFileSync(path.join(graders, file), 'utf8'), /\\\? 1 : -1/, `${file} matches the text of the old comparator`);
    }
  });
}

test('both cases hold the same hidden tests', () => {
  const [plain, routed] = CASES.map((dir) => fs.readdirSync(path.join(dir, 'hidden')).sort().map((file) => [file, fs.readFileSync(path.join(dir, 'hidden', file), 'utf8')]));
  assert.deepEqual(routed, plain);
});
