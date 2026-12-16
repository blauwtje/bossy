import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { after, before, test } from 'node:test';
import { REPOSITORY_ROOT } from './harness.mjs';

const COVER = path.join(REPOSITORY_ROOT, 'scripts/cover.mjs');
const PLAN = [
  '# Plan',
  '',
  'Facts mention `Files:` and `src/ignored.mjs` outside a task.',
  '',
  '### Task 1: one',
  'Depends on: none | Files: `src/a.mjs`, `lib/` | Proof: x',
  '',
  '### Task 2: two',
  'Depends on: none | Files: `src/b.mjs` | Proof: y',
  ''
].join('\n');

let repo;
let planPath;
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
const write = (file, text = 'x\n') => {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), text);
};
const cover = (folder = '') => spawnSync(process.execPath, [COVER, planPath, '--base', 'base'], { cwd: path.join(repo, folder), encoding: 'utf8' });

before(() => {
  repo = mkdtempSync(path.join(tmpdir(), 'cover-'));
  planPath = path.join(repo, '..', `${path.basename(repo)}-plan.md`);
  writeFileSync(planPath, PLAN);
  git('init', '-q');
  git('config', 'user.email', 'user@example.com');
  git('config', 'user.name', 'Jane Doe');
  write('README.md');
  write('src/a.mjs');
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  git('tag', 'base');
});

after(() => {
  rmSync(repo, { recursive: true, force: true });
  rmSync(planPath, { force: true });
});

test('files named in a task and markdown files need no rule', () => {
  write('src/a.mjs', 'changed\n');
  write('lib/deep/c.mjs');
  write('README.md', 'changed\n');
  write('notes/extra.md');
  const run = cover();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /^OK /);
  assert.equal(run.stdout.trim().split('\n').length, 1);
});

test('uncommitted and untracked files that no task lists get NO RULE, committed ones too', () => {
  write('src/ignored.mjs');
  write('src/untracked.mjs');
  write('src/a.mjs', 'changed again\n');
  git('add', 'src/ignored.mjs');
  git('commit', '-q', '-m', 'work');
  write('src/a.mjs', 'uncommitted\n');
  write('src/other.mjs');
  const run = cover();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.deepEqual(run.stdout.trim().split('\n').sort(), [
    'NO RULE src/ignored.mjs',
    'NO RULE src/other.mjs',
    'NO RULE src/untracked.mjs'
  ]);
});

test('paths stay repo-relative and unquoted when run from a subfolder', () => {
  write('lib/café.mjs');
  write('tools/x.mjs');
  const run = cover('src');
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.deepEqual(run.stdout.trim().split('\n').sort(), [
    'NO RULE src/ignored.mjs',
    'NO RULE src/other.mjs',
    'NO RULE src/untracked.mjs',
    'NO RULE tools/x.mjs'
  ]);
});

test('a #### subheading inside a task keeps the Files: lines after it', () => {
  const plan = path.join(repo, '..', `${path.basename(repo)}-sub.md`);
  writeFileSync(plan, ['### Task 1: one', '#### Notes', 'Depends on: none | Files: `src/c.mjs`, `src/a.mjs`, `src/ignored.mjs`, `src/other.mjs`, `src/untracked.mjs`, `lib/`, `tools/`', '## Facts', 'Files: `src/b.mjs`', ''].join('\n'));
  write('src/b.mjs');
  write('src/c.mjs');
  const run = spawnSync(process.execPath, [COVER, plan, '--base', 'base'], { cwd: repo, encoding: 'utf8' });
  rmSync(plan, { force: true });
  rmSync(path.join(repo, 'src/b.mjs'), { force: true });
  rmSync(path.join(repo, 'src/c.mjs'), { force: true });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(run.stdout, 'NO RULE src/b.mjs\n');
});

test('a plan with CRLF line ends reads its Files: paths', () => {
  const plan = path.join(repo, '..', `${path.basename(repo)}-crlf.md`);
  writeFileSync(plan, ['### Task 1: one', 'Files: `src/a.mjs`, `src/ignored.mjs`, `src/other.mjs`, `src/untracked.mjs`, `lib/`, `tools/x.mjs`', '### Task 2: two', 'Files:', '`src/zz.mjs`', ''].join('\r\n'));
  const run = spawnSync(process.execPath, [COVER, plan, '--base', 'base'], { cwd: repo, encoding: 'utf8' });
  rmSync(plan, { force: true });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test('a --base value that starts with a dash is refused before git runs', () => {
  for (const base of ['--output=/tmp/x', '-p']) {
    const run = spawnSync(process.execPath, [COVER, planPath, `--base=${base}`], { cwd: repo, encoding: 'utf8' });
    assert.equal(run.status, 2, base + run.stdout + run.stderr);
    assert.match(run.stderr, /--base/);
  }
});

test('a diff whose file list is over 1 MB still reports', () => {
  const dir = path.join(repo, 'many');
  mkdirSync(dir);
  const stem = 'n'.repeat(120);
  for (let index = 0; index < 9000; index += 1) writeFileSync(path.join(dir, `${stem}-${index}.mjs`), '');
  const run = spawnSync(process.execPath, [COVER, planPath, '--base', 'base'], { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const slowReader = spawnSync('/bin/sh', ['-c', '"$0" "$1" "$2" --base base | (sleep 1; cat)', process.execPath, COVER, planPath], { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  rmSync(dir, { recursive: true, force: true });
  assert.equal(run.status, 1, run.stderr);
  assert.match(slowReader.stdout, /NO RULE many\/n+-8999\.mjs/);
});

const withPlan = (lines, args, run = (plan) => spawnSync(process.execPath, [COVER, plan, ...args], { cwd: repo, encoding: 'utf8' })) => {
  const plan = path.join(repo, '..', `${path.basename(repo)}-proofs.md`);
  writeFileSync(plan, lines.join('\n'));
  try {
    return run(plan);
  } finally {
    rmSync(plan, { force: true });
  }
};

test('a plan without tasks exits 1 and says how to add one', () => {
  for (const args of [['--proofs'], ['--base', 'base'], ['--base', 'base', '--task', '1']]) {
    let planFile;
    const run = withPlan(['# Plan', '', '## Acceptance', '', '- It works.'], args, (plan) => {
      planFile = plan;
      return spawnSync(process.execPath, [COVER, plan, ...args], { cwd: repo, encoding: 'utf8' });
    });
    assert.equal(run.status, 1, args.join(' ') + run.stdout + run.stderr);
    assert.equal(run.stdout, `NO TASKS ${planFile}: add a "### Task <n>: <title>" heading per task, with "Files:" (each path in backticks) and "Proof:" (one command) below it\n`);
  }
});

test('a plan file that does not exist exits 2 with one line that names it', () => {
  const missing = path.join(repo, 'no-such-plan.md');
  for (const args of [['--proofs'], ['--base', 'base']]) {
    const run = spawnSync(process.execPath, [COVER, missing, ...args], { cwd: repo, encoding: 'utf8' });
    assert.equal(run.status, 2, args.join(' ') + run.stdout + run.stderr);
    assert.equal(run.stderr, `cannot read the plan ${missing} (ENOENT): pass the path of an existing plan file\n`);
  }
});

test('a task heading without a number exits 1 and says how to number it', () => {
  for (const args of [['--proofs'], ['--base', 'base'], ['--base', 'base', '--task', '1']]) {
    const run = withPlan(['### Task 1: a', 'Files: `a` | Proof: npm test', '### Task two: b', 'Files: `b` | Proof: npm test', '### Task : c', 'Files: `c` | Proof: npm test', '### Task: d', 'Files: `d` | Proof: true', '### Task2: e', '### Task', '### Tasks to come'], args);
    assert.equal(run.status, 1, args.join(' ') + run.stdout + run.stderr);
    assert.deepEqual(run.stdout.trim().split('\n'), [
      'NO NUMBER "### Task two: b": write the heading as "### Task <n>: <title>"',
      'NO NUMBER "### Task : c": write the heading as "### Task <n>: <title>"',
      'NO NUMBER "### Task: d": write the heading as "### Task <n>: <title>"',
      'NO NUMBER "### Task2: e": write the heading as "### Task <n>: <title>"',
      'NO NUMBER "### Task": write the heading as "### Task <n>: <title>"'
    ]);
  }
});

test('--proofs names every trivial proof and exits 1', () => {
  const run = withPlan([
    '### Task 1: a', 'Depends on: none | Files: `a` | Proof: true | Model: x',
    '### Task 2: b', 'Files: `a` | Proof: exit 0',
    '### Task 3: c', 'Files: `a` | Proof: echo done',
    '### Task 4: d', 'Files: `a` | Proof: true && echo ok | Model: x',
    '### Task 5: e', 'Files: `a` | Proof: :',
    '### Task 6: f', 'Files: `a` | Proof:  | Red: none (new)',
    '### Task 7: g', 'Files: `a` | Proof: printf ok'
  ], ['--proofs']);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.deepEqual(run.stdout.trim().split('\n'), [
    'TRIVIAL PROOF Task 1: true',
    'TRIVIAL PROOF Task 2: exit 0',
    'TRIVIAL PROOF Task 3: echo done',
    'TRIVIAL PROOF Task 4: true && echo ok',
    'TRIVIAL PROOF Task 5: :',
    'TRIVIAL PROOF Task 6: ',
    'TRIVIAL PROOF Task 7: printf ok'
  ]);
});

test('--proofs accepts real proofs, also when chained with an echo', () => {
  const run = withPlan([
    '### Task 1: a', 'Files: `a` | Proof: npm test | Red: none (docs)',
    '### Task 2: b', 'Files: `a` | Proof: echo start && node --test x.mjs | Model: x'
  ], ['--proofs']);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(run.stdout, 'OK 2 proofs\n');
});

test('--proofs keeps pipes inside the proof command', () => {
  const run = withPlan([
    '### Task 1: a', 'Files: `a` | Proof: printf x | node check.mjs | Model: x',
    '### Task 2: b', 'Files: `a` | Proof: echo a | cat'
  ], ['--proofs']);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(run.stdout, 'OK 2 proofs\n');
});

test('--task limits covered paths to one task and refuses an unknown task', () => {
  write('src/b.mjs');
  const planFor = (args) => withPlan(PLAN.split('\n'), args);
  const inScope = planFor(['--base', 'base', '--task', '1']);
  assert.equal(inScope.status, 1, inScope.stdout + inScope.stderr);
  assert.match(inScope.stdout, /NO RULE src\/b\.mjs/);
  const unknown = planFor(['--base', 'base', '--task', '9']);
  assert.equal(unknown.status, 2, unknown.stdout + unknown.stderr);
  assert.match(unknown.stderr, /unknown task 9/);
  rmSync(path.join(repo, 'src/b.mjs'), { force: true });
});

test('a file name that starts with a space keeps it', () => {
  write(' first.mjs');
  const run = cover();
  rmSync(path.join(repo, ' first.mjs'));
  assert.ok(run.stdout.split('\n').includes('NO RULE  first.mjs'), run.stdout + run.stderr);
});
