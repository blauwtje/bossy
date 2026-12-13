import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Jane Doe',
  GIT_AUTHOR_EMAIL: 'user@example.com',
  GIT_COMMITTER_NAME: 'Jane Doe',
  GIT_COMMITTER_EMAIL: 'user@example.com',
  GIT_CONFIG_GLOBAL: os.devNull,
  GIT_CONFIG_NOSYSTEM: '1'
};
for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete GIT_ENV[name];

async function changedLines(dir) {
  const mod = await import(pathToFileURL(path.join(root, 'src/diff-size.js')).href);
  return Number(await mod.changedLines(dir));
}

function git(dir, ...args) {
  return execFileSync('git', args, { cwd: dir, env: GIT_ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

const lines = (count, prefix = 'line') => Array.from({ length: count }, (_, index) => prefix + ' ' + (index + 1)).join('\n') + '\n';

function makeRepo(files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diff-size-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Jane Doe');
  git(dir, 'config', 'user.email', 'user@example.com');
  git(dir, 'config', 'commit.gpgsign', 'false');
  git(dir, 'config', 'core.autocrlf', 'false');
  fs.writeFileSync(path.join(dir, '.gitignore'), '*.log\nbuild/\n');
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'initial');
  return dir;
}

const write = (dir, name, content) => {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  fs.writeFileSync(path.join(dir, name), content);
};
const replaceLine = (text, number, value) => text.split('\n').map((line, index) => (index === number - 1 ? value : line)).join('\n');

test('a clean repository has 0 changed lines', async () => {
  const dir = makeRepo({ 'a.txt': lines(5) });
  assert.equal(await changedLines(dir), 0);
});

test('one edited line in the middle of a file counts as one removed plus one added, not the context around it', async () => {
  const dir = makeRepo({ 'a.txt': lines(20) });
  write(dir, 'a.txt', replaceLine(lines(20), 10, 'changed'));
  assert.equal(await changedLines(dir), 2);
});

test('edits in separate places of one file add up', async () => {
  const dir = makeRepo({ 'a.txt': lines(30) });
  write(dir, 'a.txt', replaceLine(replaceLine(lines(30), 3, 'first'), 25, 'second'));
  assert.equal(await changedLines(dir), 4);
});

test('lines whose own text starts with - or + count once each', async () => {
  const dir = makeRepo({ 'a.txt': '-old one\n+old two\n--- rule\nkeep\n' });
  write(dir, 'a.txt', '-diff\n+plus\n+++ rule\nkeep\n');
  assert.equal(await changedLines(dir), 6);
  write(dir, 'b.txt', '-a\n--b\n+c\n++d\n');
  assert.equal(await changedLines(dir), 10);
});

test('staged and unstaged changes both count', async () => {
  const dir = makeRepo({ 'a.txt': lines(10), 'b.txt': lines(10) });
  write(dir, 'a.txt', replaceLine(lines(10), 2, 'staged'));
  git(dir, 'add', 'a.txt');
  write(dir, 'b.txt', replaceLine(lines(10), 8, 'unstaged'));
  assert.equal(await changedLines(dir), 4);
});

test('a change that is staged and then reverted on disk counts 0, because the working tree equals HEAD', async () => {
  const dir = makeRepo({ 'a.txt': lines(10) });
  write(dir, 'a.txt', replaceLine(lines(10), 4, 'temporary'));
  git(dir, 'add', 'a.txt');
  write(dir, 'a.txt', lines(10));
  assert.equal(await changedLines(dir), 0);
});

test('a file that is both staged and edited again is counted against HEAD once', async () => {
  const dir = makeRepo({ 'a.txt': lines(10) });
  write(dir, 'a.txt', replaceLine(lines(10), 4, 'one'));
  git(dir, 'add', 'a.txt');
  write(dir, 'a.txt', replaceLine(replaceLine(lines(10), 4, 'one'), 9, 'two'));
  assert.equal(await changedLines(dir), 4);
});

test('an untracked text file counts all its lines, also inside a new folder', async () => {
  const dir = makeRepo({ 'a.txt': lines(3) });
  write(dir, 'new.txt', lines(3, 'new'));
  write(dir, 'deep/er/more.txt', lines(4, 'more'));
  assert.equal(await changedLines(dir), 7);
});

test('an ignored file counts 0, and so does an ignored folder', async () => {
  const dir = makeRepo({ 'a.txt': lines(3) });
  write(dir, 'debug.log', lines(50));
  write(dir, 'build/out.txt', lines(50));
  assert.equal(await changedLines(dir), 0);
});

test('a deleted file counts its lines, whether the removal is staged or not', async () => {
  const dir = makeRepo({ 'a.txt': lines(5), 'b.txt': lines(7) });
  fs.rmSync(path.join(dir, 'a.txt'));
  assert.equal(await changedLines(dir), 5);
  git(dir, 'rm', '-q', 'b.txt');
  assert.equal(await changedLines(dir), 12);
});

test('a binary file counts 0, new or changed', async () => {
  const dir = makeRepo({ 'img.bin': Buffer.from([0, 1, 2, 0, 255, 10, 0, 3]) });
  write(dir, 'img.bin', Buffer.from([0, 9, 9, 0, 255, 10, 10, 10, 0, 4]));
  write(dir, 'new.bin', Buffer.from([0, 1, 0, 2, 10, 0, 10, 0]));
  assert.equal(await changedLines(dir), 0);
  write(dir, 'text.txt', lines(2));
  assert.equal(await changedLines(dir), 2);
});

test('a symlink counts 0, new or pointing somewhere else, and the file it points to counts on its own', async () => {
  const dir = makeRepo({ 'target.txt': lines(4), 'other.txt': lines(4) });
  fs.symlinkSync('target.txt', path.join(dir, 'link'));
  assert.equal(await changedLines(dir), 0);
  git(dir, 'add', 'link');
  git(dir, 'commit', '-q', '-m', 'add link');
  fs.rmSync(path.join(dir, 'link'));
  fs.symlinkSync('other.txt', path.join(dir, 'link'));
  assert.equal(await changedLines(dir), 0);
  write(dir, 'target.txt', replaceLine(lines(4), 1, 'changed'));
  assert.equal(await changedLines(dir), 2);
});

test('a staged rename without edits counts 0', async () => {
  const dir = makeRepo({ 'old-name.txt': lines(30) });
  git(dir, 'mv', 'old-name.txt', 'new-name.txt');
  assert.equal(await changedLines(dir), 0);
});

test('a staged rename with one edited line counts only that edit', async () => {
  const dir = makeRepo({ 'old-name.txt': lines(30) });
  fs.mkdirSync(path.join(dir, 'moved'));
  git(dir, 'mv', 'old-name.txt', 'moved/new-name.txt');
  write(dir, 'moved/new-name.txt', replaceLine(lines(30), 15, 'edited'));
  assert.equal(await changedLines(dir), 2);
});

test('a file removed from the index with rm --cached but still on disk counts as unchanged', async () => {
  const dir = makeRepo({ 'a.txt': lines(12), 'b.txt': lines(3) });
  git(dir, 'rm', '-q', '--cached', 'a.txt');
  assert.equal(await changedLines(dir), 0);
  write(dir, 'b.txt', replaceLine(lines(3), 1, 'x'));
  assert.equal(await changedLines(dir), 2);
});

test('an edit to a file marked assume-unchanged still counts', async () => {
  const dir = makeRepo({ 'a.txt': lines(10), 'b.txt': lines(10) });
  git(dir, 'update-index', '--assume-unchanged', 'a.txt');
  write(dir, 'a.txt', replaceLine(lines(10), 5, 'hidden edit'));
  assert.equal(await changedLines(dir), 2);
  write(dir, 'b.txt', replaceLine(lines(10), 5, 'plain edit'));
  assert.equal(await changedLines(dir), 4);
});

test('a file with no final newline counts like any other file', async () => {
  const dir = makeRepo({ 'a.txt': 'one\ntwo\nthree' });
  write(dir, 'a.txt', 'one\ntwo\nchanged');
  assert.equal(await changedLines(dir), 2);
  write(dir, 'new.txt', 'x\ny\nz');
  assert.equal(await changedLines(dir), 5);
});

test('the result is a plain number and the working tree is not touched', async () => {
  const dir = makeRepo({ 'a.txt': lines(6) });
  write(dir, 'a.txt', replaceLine(lines(6), 2, 'edit'));
  write(dir, 'new.txt', lines(2));
  git(dir, 'add', 'a.txt');
  const before = git(dir, 'status', '--porcelain');
  const count = await changedLines(dir);
  assert.equal(typeof count, 'number');
  assert.equal(count, 4);
  assert.equal(git(dir, 'status', '--porcelain'), before, 'the status must not change');
  assert.equal(git(dir, 'diff', '--cached', '--numstat'), '1\t1\ta.txt\n', 'the index must not change');
});
