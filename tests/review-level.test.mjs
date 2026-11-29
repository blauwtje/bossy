import assert from 'node:assert/strict';
import { REPOSITORY_ROOT } from './harness.mjs';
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
  assert.match(result.detail, /skills\/a\/SKILL\.md:2 runs code-review without a level/);
});

test('an unknown level fails', () => {
  const result = run({ 'agents/b.md': 'Run the `code-review` skill at level `max`.' });
  assert.equal(result.ok, false);
});

test('a tree with no code-review call fails', () => {
  const result = run({ 'skills/a/SKILL.md': 'nothing here' });
  assert.equal(result.ok, false);
  assert.match(result.detail, /inspected nothing/);
});

test('the real repository passes', async () => {
  const { createRepository } = await import('../scripts/lib/repository.mjs');
  const results = [];
  checkReviewLevel({ assert: (ok, name, d) => results.push({ ok, detail: ok ? d.pass : d.fail }) }, createRepository(REPOSITORY_ROOT));
  assert.equal(results[0].ok, true, results[0].detail);
});
