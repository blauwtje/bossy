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
