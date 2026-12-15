import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const SCRIPT = path.join(REPOSITORY_ROOT, 'scripts/wave.mjs');
const IDENTITY = { GIT_AUTHOR_NAME: 'Jane Doe', GIT_AUTHOR_EMAIL: 'user@example.com', GIT_COMMITTER_NAME: 'Jane Doe', GIT_COMMITTER_EMAIL: 'user@example.com' };

function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...IDENTITY } });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function commit(cwd, file, text, message) {
  fs.writeFileSync(path.join(cwd, file), text);
  git(cwd, 'add', '--', file);
  git(cwd, 'commit', '-q', '-m', message);
}

function checkout() {
  const tmp = fs.realpathSync(tempDir('wave-tmp-'));
  const repo = fs.realpathSync(tempDir('wave-repo-'));
  git(repo, 'init', '-q', '-b', 'run');
  fs.writeFileSync(path.join(repo, 'shared.txt'), 'base\n');
  git(repo, 'add', '--', 'shared.txt');
  commit(repo, '.gitignore', 'node_modules/\n', 'chore: base');
  fs.mkdirSync(path.join(repo, 'node_modules'));
  const hash = crypto.createHash('sha1').update(repo).digest('hex').slice(0, 8);
  return { tmp, repo, scratch: path.join(tmp, 'bossy', `${path.basename(repo)}-${hash}`) };
}

function wave({ tmp, repo }, ...args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: repo, encoding: 'utf8', env: { ...process.env, ...IDENTITY, TMPDIR: tmp } });
  return { status: result.status, lines: result.stdout.trim().split('\n'), stderr: result.stderr };
}

const branches = (repo) => git(repo, 'branch', '--format=%(refname:short)').split('\n');

test('start adds a worktree and branch per task under the scratch dir with node_modules linked', () => {
  const where = checkout();
  const { status, lines } = wave(where, 'start', 'topic', '1', '2');
  assert.equal(status, 0, lines.join('\n'));
  for (const n of ['1', '2']) {
    const worktree = path.join(where.scratch, `wt-topic-${n}`);
    assert.ok(lines.includes(`${n} ready ${worktree}`), lines.join('\n'));
    assert.equal(git(worktree, 'branch', '--show-current'), `topic-${n}`);
    assert.equal(fs.realpathSync(path.join(worktree, 'node_modules')), path.join(where.repo, 'node_modules'));
  }
});

test('start keeps the clean worktree of another topic with the same task number', () => {
  const where = checkout();
  wave(where, 'start', 'alpha', '1');
  const { status, lines } = wave(where, 'start', 'beta', '1');
  assert.equal(status, 0, lines.join('\n'));
  assert.ok(fs.existsSync(path.join(where.scratch, 'wt-alpha-1')));
  assert.ok(fs.existsSync(path.join(where.scratch, 'wt-beta-1')));
  assert.deepEqual(branches(where.repo), ['alpha-1', 'beta-1', 'run']);
});

test('start keeps a branch whose commits lack the task trailer and says how to go on', () => {
  const where = checkout();
  wave(where, 'start', 'topic', '2');
  const worktree = path.join(where.scratch, 'wt-topic-2');
  commit(worktree, 'two.txt', 'two\n', 'feat: two\n\nPlan-task: topic/9');
  const last = git(worktree, 'rev-parse', '--short', 'HEAD');
  const { status, lines } = wave(where, 'start', 'topic', '2');
  assert.equal(status, 1, lines.join('\n'));
  assert.equal(lines[0], `2 BLOCKED branch topic-2 holds 1 commits without the Plan-task trailer topic/2, last ${last}: amend the trailer or delete the branch`);
  assert.ok(fs.existsSync(path.join(worktree, 'two.txt')));
  assert.ok(branches(where.repo).includes('topic-2'));
});

test('start picks up a leftover whose commit names the task and replaces an empty one', () => {
  const where = checkout();
  wave(where, 'start', 'topic', '1', '2');
  commit(path.join(where.scratch, 'wt-topic-1'), 'one.txt', 'one\n', 'feat: one\n\nPlan-task: topic/1');
  const { status, lines } = wave(where, 'start', 'topic', '1', '2');
  assert.equal(status, 0, lines.join('\n'));
  assert.ok(lines.includes(`1 built ${path.join(where.scratch, 'wt-topic-1')}`), lines.join('\n'));
  assert.ok(lines.includes(`2 ready ${path.join(where.scratch, 'wt-topic-2')}`), lines.join('\n'));
  assert.ok(fs.existsSync(path.join(where.scratch, 'wt-topic-1', 'one.txt')));
});

test('land cherry-picks each task onto the run branch and removes its worktree and branch', () => {
  const where = checkout();
  wave(where, 'start', 'topic', '1', '2');
  commit(path.join(where.scratch, 'wt-topic-1'), 'one.txt', 'one\n', 'feat: one\n\nPlan-task: topic/1');
  commit(path.join(where.scratch, 'wt-topic-2'), 'two.txt', 'two\n', 'feat: two\n\nPlan-task: topic/2');
  const { status, lines } = wave(where, 'land', 'topic', '1', '2');
  assert.equal(status, 0, lines.join('\n'));
  assert.match(lines.join('\n'), /^1 landed \w+$/m);
  assert.match(lines.join('\n'), /^2 landed \w+$/m);
  assert.equal(git(where.repo, 'log', '--format=%s', '-2'), 'feat: two\nfeat: one');
  assert.ok(!fs.existsSync(path.join(where.scratch, 'wt-topic-1')));
  assert.ok(!fs.existsSync(path.join(where.scratch, 'wt-topic-2')));
  assert.deepEqual(branches(where.repo), ['run']);
  assert.ok(fs.existsSync(path.join(where.repo, 'node_modules')));
});

test('land aborts a conflicting cherry-pick, names the task and still lands the others', () => {
  const where = checkout();
  wave(where, 'start', 'topic', '1', '2');
  commit(path.join(where.scratch, 'wt-topic-1'), 'shared.txt', 'one\n', 'feat: one\n\nPlan-task: topic/1');
  commit(path.join(where.scratch, 'wt-topic-2'), 'shared.txt', 'two\n', 'feat: two\n\nPlan-task: topic/2');
  const last = git(where.repo, 'rev-parse', '--short', 'topic-2');
  const { status, lines } = wave(where, 'land', 'topic', '1', '2');
  assert.notEqual(status, 0);
  assert.match(lines.join('\n'), /^1 landed \w+$/m);
  assert.ok(lines.includes(`2 CONFLICT in shared.txt, branch topic-2 last ${last}`), lines.join('\n'));
  assert.equal(git(where.repo, 'status', '--porcelain'), '');
  assert.equal(fs.readFileSync(path.join(where.repo, 'shared.txt'), 'utf8'), 'one\n');
  assert.ok(!fs.existsSync(path.join(where.scratch, 'wt-topic-2')));
  assert.deepEqual(branches(where.repo), ['run']);
  assert.ok(wave(where, 'start', 'topic', '2').lines.includes(`2 ready ${path.join(where.scratch, 'wt-topic-2')}`));
});

test('land keeps the worktree and gives the git reason when a cherry-pick stops without a conflict', () => {
  const where = checkout();
  wave(where, 'start', 'topic', '1');
  commit(path.join(where.scratch, 'wt-topic-1'), 'shared.txt', 'one\n', 'feat: one\n\nPlan-task: topic/1');
  fs.writeFileSync(path.join(where.repo, 'shared.txt'), 'not committed\n');
  const { status, lines } = wave(where, 'land', 'topic', '1');
  assert.notEqual(status, 0);
  assert.match(lines.join('\n'), /^1 BLOCKED .*would be overwritten/m);
  assert.equal(fs.readFileSync(path.join(where.repo, 'shared.txt'), 'utf8'), 'not committed\n');
  assert.ok(fs.existsSync(path.join(where.scratch, 'wt-topic-1')));
  assert.ok(branches(where.repo).includes('topic-1'));
});

test('land reports a landed task with a dirty worktree as landed and keeps the worktree', () => {
  const where = checkout();
  wave(where, 'start', 'topic', '1');
  const worktree = path.join(where.scratch, 'wt-topic-1');
  commit(worktree, 'one.txt', 'one\n', 'feat: one\n\nPlan-task: topic/1');
  fs.writeFileSync(path.join(worktree, 'stray.txt'), 'stray\n');
  const { status, lines } = wave(where, 'land', 'topic', '1');
  assert.equal(status, 0, lines.join('\n'));
  assert.match(lines.join('\n'), new RegExp(`^1 landed \\w+, worktree kept: dirty ${worktree.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'm'));
  assert.equal(git(where.repo, 'log', '--format=%s', '-1'), 'feat: one');
  assert.ok(fs.existsSync(path.join(worktree, 'stray.txt')));
  assert.ok(branches(where.repo).includes('topic-1'));
});

test('the build skill runs waves through the bossy command it allows', () => {
  const skill = fs.readFileSync(path.join(REPOSITORY_ROOT, 'skills/build/SKILL.md'), 'utf8');
  const waves = fs.readFileSync(path.join(REPOSITORY_ROOT, 'skills/build/references/waves.md'), 'utf8');
  assert.match(skill, /\(references\/waves\.md\)/);
  assert.match(skill.match(/^allowed-tools: (.+)$/m)[1], /Bash\(bossy wave \*\)/);
  assert.match(waves, /`bossy wave start /);
  assert.match(waves, /`bossy wave land /);
  assert.doesNotMatch(waves, /git worktree add|git cherry-pick --abort/);
});
