import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createRepository } from '../scripts/lib/repository.mjs';

test('listedFiles lists tracked and untracked files and skips gitignored ones', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'exo-repository-'));
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  git('init');
  fs.writeFileSync(path.join(root, '.gitignore'), 'ignored-zq.txt\n');
  fs.writeFileSync(path.join(root, 'added-zq.txt'), 'a');
  fs.writeFileSync(path.join(root, 'untracked-zq.txt'), 'b');
  fs.writeFileSync(path.join(root, 'ignored-zq.txt'), 'c');
  git('add', 'added-zq.txt');
  const listed = createRepository(root).listedFiles((file) => file.endsWith('-zq.txt'));
  assert.deepEqual(listed.map((file) => path.basename(file)).sort(), ['added-zq.txt', 'untracked-zq.txt']);
});
