import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { createRepository } from '../scripts/lib/repository.mjs';
import { tempDir, writeFiles } from './harness.mjs';

test('listedFiles lists tracked and untracked files and skips gitignored ones', () => {
  const root = writeFiles(tempDir('bossy-repository-'), {
    '.gitignore': 'ignored-zq.txt\n',
    'added-zq.txt': 'a',
    'untracked-zq.txt': 'b',
    'ignored-zq.txt': 'c'
  });
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  git('init');
  git('add', 'added-zq.txt');
  const listed = createRepository(root).listedFiles((file) => file.endsWith('-zq.txt'));
  assert.deepEqual(listed.map((file) => path.basename(file)).sort(), ['added-zq.txt', 'untracked-zq.txt']);
});
