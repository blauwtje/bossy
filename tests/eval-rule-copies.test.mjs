import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT } from './harness.mjs';

const REPO_RULES = path.join(REPOSITORY_ROOT, '.claude', 'CLAUDE.md');

const read = (file) => fs.readFileSync(file, 'utf8');
const bullets = (text) => text.match(/^- .*(?:\n[ \t]+\S.*)*/gm) ?? [];

function appendedBullets(name) {
  const prompt = read(path.join(REPOSITORY_ROOT, 'evals', name, 'prompt.md'));
  const header = /^---\n([\s\S]*?)\n---\n/.exec(prompt)?.[1] ?? '';
  const block = /^append_system_prompt: \|\n((?:[ \t]+.*(?:\n|$))+)/m.exec(header)?.[1];
  assert.ok(block, 'evals/' + name + '/prompt.md needs an append_system_prompt: | block with the rule bullets');
  const indent = /^[ \t]+/.exec(block)[0];
  return bullets(block.split('\n').map((line) => line.slice(indent.length)).join('\n'));
}

const landingBullets = () => bullets(read(REPO_RULES)).filter((bullet) => bullet.includes('landing.md'));

test('evals/landing-one-word-land: the appended landing.md bullets equal the repo rules', () => {
  const expected = landingBullets();
  assert.ok(expected.length > 0, REPO_RULES + ' has no bullet that names landing.md');
  assert.deepEqual(appendedBullets('landing-one-word-land').filter((bullet) => bullet.includes('landing.md')), expected);
});
