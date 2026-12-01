import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkReviewLevel } from '../scripts/checks/review-level.mjs';
import { checkOutcome } from './check-outcome.mjs';

const run = (files) => checkOutcome(checkReviewLevel, files);

test('a code-review call at level medium passes', () => {
  const result = run({ 'skills/a/SKILL.md': 'Run the `code-review` skill at level `medium` on the diff.' });
  assert.equal(result.ok, true, result.detail);
});

test('a code-review call without a level fails and names its line', () => {
  const result = run({ 'skills/a/SKILL.md': 'text\nRun the `code-review` skill on the diff.' });
  assert.equal(result.ok, false);
  assert.match(result.detail, /skills\/a\/SKILL\.md:2 names code-review without a level/);
});

test('an unknown level fails', () => {
  const result = run({ 'agents/b.md': 'Run the `code-review` skill at level `huge`.' });
  assert.equal(result.ok, false);
});

test('a line that names code-review without run, use or invoke still needs a level', () => {
  const result = run({ 'skills/a/SKILL.md': 'Before running the `code-review` skill, commit.' });
  assert.equal(result.ok, false);
  assert.match(result.detail, /skills\/a\/SKILL\.md:1 names code-review without a level/);
});

for (const level of ['xhigh', 'max']) {
  test(`level ${level} fails`, () => {
    const result = run({ 'agents/b.md': `Run the \`code-review\` skill at level \`${level}\`.` });
    assert.equal(result.ok, false);
  });
}

test('a tree with no code-review call fails', () => {
  const result = run({ 'skills/a/SKILL.md': 'nothing here' });
  assert.equal(result.ok, false);
  assert.match(result.detail, /inspected nothing/);
});
