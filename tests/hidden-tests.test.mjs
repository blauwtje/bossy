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

const SCAFFOLD = `set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
echo base > notes.txt
git add -A
git commit -q -m init
`;

const HIDDEN_FEATURE = `
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

test('feature.txt exists', () => {
  assert.ok(fs.existsSync('feature.txt'));
});

test('feature.txt says done', () => {
  assert.equal(fs.readFileSync('feature.txt', 'utf8'), 'done\\n');
});
`;

const HIDDEN_NEEDS_OTHER = `${HIDDEN_FEATURE}
test('other.txt exists', () => {
  assert.ok(fs.existsSync('other.txt'));
});
`;

const HIDDEN_PASSES_BARE = `
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

test('notes.txt exists', () => {
  assert.ok(fs.existsSync('notes.txt'));
});
`;

const PATCH = `diff --git a/feature.txt b/feature.txt
new file mode 100644
--- /dev/null
+++ b/feature.txt
@@ -0,0 +1 @@
+done
`;

const CATEGORY = 'Failure category: Plan not runnable (13 of 384 sessions).';

function prompt({ tags = '[capability]', turns = 'max_turns: 60\n', description = `One sentence. ${CATEGORY}` } = {}) {
  return `---\ndescription: "${description}"\n${turns}timeout_seconds: 900\ntags: ${tags}\n---\nDo the thing.\n`;
}

function capabilityFiles(name, { promptText = prompt(), hidden = HIDDEN_FEATURE, patch = PATCH } = {}) {
  return {
    [`${name}/prompt.md`]: promptText,
    [`${name}/scaffold.sh`]: SCAFFOLD,
    [`${name}/hidden/feature.test.mjs`]: hidden,
    [`${name}/reference.patch`]: patch
  };
}

function evalsFixture(files) {
  const evals = path.join(tempDir(), 'evals');
  writeFiles(evals, files);
  return evals;
}

test('check passes a right regression case and a right capability case', () => {
  const evals = evalsFixture({
    'calm/prompt.md': prompt({ tags: '[regression]', turns: 'max_turns: 30\n' }),
    ...capabilityFiles('grows')
  });
  const result = hiddenTests('check', evals);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trimEnd().split('\n'), ['calm regression', 'grows capability bare 0/2 reference 2/2']);
});

const BAD_CASES = [
  ['no kind tag', { 'bad/prompt.md': prompt({ tags: '[tune]' }) }, /bad: give tags: exactly one/],
  ['both kind tags', { 'bad/prompt.md': prompt({ tags: '[regression, capability]' }) }, /bad: give tags: exactly one/],
  ['capability with max_turns 30', capabilityFiles('bad', { promptText: prompt({ turns: 'max_turns: 30\n' }) }), /bad: add max_turns: 60/],
  ['capability without a failure category', capabilityFiles('bad', { promptText: prompt({ description: 'One sentence.' }) }), /bad: end the description with "Failure category/],
  ['capability whose hidden tests pass on the bare scaffold', capabilityFiles('bad', { hidden: HIDDEN_PASSES_BARE }), /bad: every hidden test passes on the bare scaffold/],
  ['capability whose reference patch leaves a hidden test failing', capabilityFiles('bad', { hidden: HIDDEN_NEEDS_OTHER }), /bad: reference\.patch leaves 1 hidden tests failing/]
];

for (const [name, files, problem] of BAD_CASES) {
  test(`check fails with the case name for ${name}`, () => {
    const evals = evalsFixture({ 'fine/prompt.md': prompt({ tags: '[regression]' }), ...files });
    const result = hiddenTests('check', evals);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stderr, problem);
    assert.doesNotMatch(result.stderr, /fine/);
  });
}

test('check fails when the evals directory holds no case', () => {
  const result = hiddenTests('check', evalsFixture({ 'results/notes.txt': 'x' }));
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no case with a prompt\.md/);
});

const REGRESSION_CASES = [
  'build-dependent-tests',
  'build-file-outside-plan',
  'build-plan-committed',
  'build-red-first',
  'build-stale-plan',
  'build-unwired-command',
  'diagnose-broad-fix',
  'diagnose-stale-rate',
  'orchestrator-band',
  'spec-late-fees',
  'spec-one-question'
];

test('the real suite passes check', () => {
  const result = hiddenTests('check', path.join(REPOSITORY_ROOT, 'evals'));
  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trimEnd().split('\n');
  for (const name of REGRESSION_CASES) assert.ok(lines.includes(`${name} regression`), name);
});
