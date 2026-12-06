import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { REPOSITORY_ROOT, tempDir, writeFiles } from './harness.mjs';

const SCRIPT = path.join(REPOSITORY_ROOT, 'scripts/hidden-tests.mjs');

function hiddenTests(...args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
}

const READS_A_AND_B = `
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

test('a.txt says alpha', () => {
  fs.writeFileSync('scratch.txt', 'left behind');
  assert.equal(fs.readFileSync('a.txt', 'utf8'), 'alpha');
});

test('b.txt says beta', () => {
  assert.equal(fs.readFileSync('b.txt', 'utf8'), 'beta');
});
`;

function snapshot(directory) {
  return fs.readdirSync(directory, { recursive: true }).sort().map((entry) => {
    const file = path.join(directory, entry);
    return fs.statSync(file).isFile() ? `${entry}=${fs.readFileSync(file, 'utf8')}` : entry;
  });
}

test('run prints hidden 1/2 for a workspace that satisfies one test and leaves it unchanged', () => {
  const root = tempDir();
  writeFiles(root, { 'case/hidden/x.test.mjs': READS_A_AND_B, 'work/a.txt': 'alpha' });
  const before = snapshot(path.join(root, 'work'));
  const result = hiddenTests('run', path.join(root, 'case'), path.join(root, 'work'));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trimEnd().split('\n').at(-1), 'hidden 1/2');
  assert.deepEqual(snapshot(path.join(root, 'work')), before);
});

test('run fails naming a workspace that is missing', () => {
  const root = tempDir();
  writeFiles(root, { 'case/hidden/x.test.mjs': READS_A_AND_B });
  const result = hiddenTests('run', path.join(root, 'case'), path.join(root, 'gone'));
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no workspace at .*gone/);
});

test('an unknown subcommand or a missing argument prints the usage and exits 2', () => {
  for (const args of [['frobnicate'], ['run', 'only-one'], ['score'], []]) {
    const result = hiddenTests(...args);
    assert.equal(result.status, 2, args.join(' '));
    assert.match(result.stderr, /usage: node scripts\/hidden-tests\.mjs run/);
  }
});

function resultsFixture(arms) {
  const root = tempDir();
  writeFiles(root, { 'suite/evals/late/hidden/x.test.mjs': READS_A_AND_B });
  let id = 0;
  const armRuns = (runs) => runs.map(({ files, costUsd }) => {
    id += 1;
    const base = path.join(root, `e-${id}`);
    fs.mkdirSync(path.join(base, 'out'), { recursive: true });
    const workspace = path.join(base, 'sealed', 'home', 'cwd');
    fs.mkdirSync(workspace, { recursive: true });
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(workspace, name), text);
    return { costUsd, tracePath: path.join(base, 'out', 'trace.jsonl') };
  });
  const entry = { name: 'late', dir: 'evals/late', arms: {} };
  for (const [arm, runs] of Object.entries(arms)) entry.arms[arm] = armRuns(runs);
  const results = path.join(root, 'results');
  writeFiles(results, { 'aggregate-result.json': JSON.stringify({ suite: { root: path.join(root, 'suite') }, cases: [entry] }) });
  return results;
}

const BOTH = { 'a.txt': 'alpha', 'b.txt': 'beta' };
const ONLY_A = { 'a.txt': 'alpha' };
const NONE = {};
const run = (files, costUsd = 0.5) => ({ files, costUsd });

function scored(arms) {
  const results = resultsFixture(arms);
  const result = hiddenTests('score', results);
  assert.equal(result.status, 0, result.stderr);
  return { result, scores: JSON.parse(fs.readFileSync(path.join(results, 'hidden-scores.json'), 'utf8')) };
}

test('score writes each run and each arm with its pass rate and mean score', () => {
  const { result, scores } = scored({
    with: [run(BOTH, 0.25), run(ONLY_A, 0.75), run(NONE, 0.5)],
    without: [run(BOTH), run(BOTH), run(ONLY_A, 0.5)]
  });
  assert.deepEqual(scores.runs.filter((entry) => entry.arm === 'with').map(({ run: number, passed, total, score, costUsd }) => ({ number, passed, total, score, costUsd })), [
    { number: 1, passed: 2, total: 2, score: 1, costUsd: 0.25 },
    { number: 2, passed: 1, total: 2, score: 0.5, costUsd: 0.75 },
    { number: 3, passed: 0, total: 2, score: 0, costUsd: 0.5 }
  ]);
  assert.equal(scores.runs.length, 6);
  assert.deepEqual(scores.cases[0].arms.with, { runs: 3, passRate: 1 / 3, meanScore: 0.5, maxCostUsd: 0.75 });
  assert.deepEqual(scores.cases[0].arms.without, { runs: 3, passRate: 2 / 3, meanScore: 5 / 6, maxCostUsd: 0.5 });
  assert.match(result.stdout, /late with: pass rate 0\.33, mean score 0\.50, max cost \$0\.75/);
  assert.match(result.stdout, /late verdict: keep/);
});

test('score fails naming the case, arm and run when a run has no cost', () => {
  const results = resultsFixture({ with: [run(BOTH), run(BOTH, null)], without: [run(BOTH)] });
  const result = hiddenTests('score', results);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /late with run 2 has no cost/);
});

const VERDICTS = [
  ['an arm is missing', { with: [run(BOTH)] }, 'one arm: no verdict'],
  ['a run costs above 1 dollar', { with: [run(BOTH), run(BOTH, 1.5)], without: [run(NONE)] }, 'over cost: cut the case below $1.00 per run'],
  ['both arms pass no run', { with: [run(ONLY_A), run(NONE)], without: [run(NONE), run(ONLY_A)] }, 'both arms 0: check the hidden tests or make the case easier'],
  ['W/OUT passes 3 of 3', { with: [run(BOTH), run(BOTH), run(BOTH)], without: [run(BOTH), run(BOTH), run(BOTH)] }, 'W/OUT above 2 of 3: make the case harder or tag it regression'],
  ['W/OUT passes 2 of 3', { with: [run(BOTH), run(BOTH), run(BOTH)], without: [run(BOTH), run(BOTH), run(ONLY_A)] }, 'keep']
];

for (const [name, arms, verdict] of VERDICTS) {
  test(`score gives the verdict "${verdict}" when ${name}`, () => {
    const { result, scores } = scored(arms);
    assert.equal(scores.cases[0].verdict, verdict);
    assert.ok(result.stdout.includes(`late verdict: ${verdict}`), result.stdout);
  });
}

test('score names the missing workspace and --keep-temp', () => {
  const results = resultsFixture({ with: [run(BOTH)], without: [run(BOTH)] });
  const aggregate = JSON.parse(fs.readFileSync(path.join(results, 'aggregate-result.json'), 'utf8'));
  const trace = aggregate.cases[0].arms.with[0].tracePath;
  fs.rmSync(path.dirname(path.dirname(trace)), { recursive: true });
  const result = hiddenTests('score', results);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no workspace at \S*sealed.home.cwd: rerun the case with --keep-temp/);
});

test('score fails when no case has hidden tests', () => {
  const root = tempDir();
  writeFiles(root, { 'suite/evals/plain/prompt.md': 'x', 'results/aggregate-result.json': JSON.stringify({ suite: { root: path.join(root, 'suite') }, cases: [{ name: 'plain', dir: 'evals/plain', arms: {} }] }) });
  const result = hiddenTests('score', path.join(root, 'results'));
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no case with hidden tests/);
});

function evalsFixture(files) {
  const evals = path.join(tempDir(), 'evals');
  writeFiles(evals, files);
  return evals;
}

const prompt = (tags) => `---\ndescription: "One sentence."\ntags: ${tags}\n---\nDo the thing.\n`;

test('check passes a regression case', () => {
  const result = hiddenTests('check', evalsFixture({ 'calm/prompt.md': prompt('[regression]') }));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trimEnd().split('\n'), ['calm regression']);
});

test('check fails with the case name for a case without the regression tag', () => {
  const result = hiddenTests('check', evalsFixture({ 'fine/prompt.md': prompt('[regression]'), 'bad/prompt.md': prompt('[tune]') }));
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stderr, /bad: give tags: \[regression\]/);
  assert.doesNotMatch(result.stderr, /fine/);
});

test('check fails when the evals directory holds no case', () => {
  const result = hiddenTests('check', evalsFixture({ 'results/notes.txt': 'x' }));
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no case with a prompt\.md/);
});

const REGRESSION_CASES = ['orchestrator-band'];

test('the real suite passes check', () => {
  const result = hiddenTests('check', path.join(REPOSITORY_ROOT, 'evals'));
  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trimEnd().split('\n');
  for (const name of REGRESSION_CASES) assert.ok(lines.includes(`${name} regression`), name);
});
