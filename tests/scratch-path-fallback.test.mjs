import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRepository } from '../scripts/lib/repository.mjs';

const root = path.resolve(import.meta.dirname, '..');
const skills = createRepository(root).skillNames().map((name) => path.join('skills', name, 'SKILL.md'));

test('no file names the scratch path without the TMPDIR fallback', () => {
  for (const file of ['BASE.md', ...skills]) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    assert.doesNotMatch(text, /\$TMPDIR\/exo\//, file);
  }
});
