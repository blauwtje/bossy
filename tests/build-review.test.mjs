import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const skill = fs.readFileSync(path.join(import.meta.dirname, '..', 'skills', 'build', 'SKILL.md'), 'utf8');
const reviewStep = skill.split('\n').find((line) => line.includes('**Review once**'));
const nextLine = skill.split('\n').find((line) => line.startsWith('Next:'));

test('a small diff skips the forked review by a size that fits a two-file change', () => {
  assert.match(reviewStep, /git diff --shortstat <start>\.\.HEAD/);
  assert.match(reviewStep, /3 files/);
  assert.match(reviewStep, /40 insertions plus deletions/);
  assert.match(reviewStep, /Review: skipped, small diff/);
  assert.match(reviewStep, /crosses no security boundary or stored format; the report then says/);
});

test('after a skipped small-diff review the push still gets its own review', () => {
  assert.match(nextLine, /`\/ship` after `Review: skipped, small diff`/);
});
