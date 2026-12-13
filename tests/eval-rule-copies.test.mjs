import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT } from './harness.mjs';

const HOME_RULES = path.join(os.userInfo().homedir, '.claude', 'CLAUDE.md');
const REPO_RULES = path.join(REPOSITORY_ROOT, '.claude', 'CLAUDE.md');
const NO_HOME_RULES = fs.existsSync(HOME_RULES) ? false : 'the passwd home has no .claude/CLAUDE.md';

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

function homeBullet(start) {
  const found = bullets(read(HOME_RULES)).filter((bullet) => bullet.startsWith('- ' + start));
  assert.equal(found.length, 1, HOME_RULES + ' needs one "' + start + '" bullet');
  return found[0];
}

const landingBullets = () => bullets(read(REPO_RULES)).filter((bullet) => bullet.includes('landing.md'));

test('evals/landing-one-word-land: the appended landing.md bullets equal the repo rules', () => {
  const expected = landingBullets();
  assert.ok(expected.length > 0, REPO_RULES + ' has no bullet that names landing.md');
  assert.deepEqual(appendedBullets('landing-one-word-land').filter((bullet) => bullet.includes('landing.md')), expected);
});

test('evals/landing-one-word-land: the appended block is those bullets and the home "Ask only before" bullet', { skip: NO_HOME_RULES }, () => {
  assert.deepEqual(appendedBullets('landing-one-word-land'), [...landingBullets(), homeBullet('Ask only before')]);
});

test('evals/rule-paste-ready-prompt: the appended block equals the two home bullets', { skip: NO_HOME_RULES }, () => {
  assert.deepEqual(appendedBullets('rule-paste-ready-prompt'), [homeBullet('Ask only before'), homeBullet('Over 30 minutes')]);
});
