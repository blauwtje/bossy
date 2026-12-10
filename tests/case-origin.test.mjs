import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkCaseOrigin } from '../scripts/checks/case-origin.mjs';
import { checkOutcome } from './check-outcome.mjs';

const yaml = (why) => `schema_version: "1.1"\nname: one\n${why === undefined ? '' : `why: ${why}\n`}context:\n  scaffold_script: scaffold.sh\n`;
const run = (files) => checkOutcome(checkCaseOrigin, files);

test('cases in evals and evals-cost that state an origin pass', () => {
  const result = run({
    'evals/a/case.yaml': yaml('"real correction, commit 276d0a23b: spec put several questions in one message"'),
    'evals-cost/b/case.yaml': yaml('synthetic, no failure on record')
  });
  assert.equal(result.ok, true, result.detail);
});

test('a case with no why key fails naming the case', () => {
  const result = run({ 'evals-cost/b/case.yaml': yaml(), 'evals/a/case.yaml': yaml('synthetic, no failure on record') });
  assert.equal(result.ok, false);
  assert.match(result.detail, /evals-cost\/b\/case\.yaml has no origin/);
  assert.doesNotMatch(result.detail, /evals\/a\//);
});

test('a why that starts with unknown is no origin', () => {
  for (const unknown of ['"unknown, candidate to remove"', '"Unknown"', 'UNKNOWN origin']) {
    const result = run({ 'evals/a/case.yaml': yaml(unknown) });
    assert.equal(result.ok, false, unknown);
    assert.match(result.detail, /evals\/a\/case\.yaml has no origin/);
  }
});

test('an empty or blank why value fails', () => {
  for (const blank of ['""', "''", '   ']) {
    const result = run({ 'evals/a/case.yaml': yaml(blank) });
    assert.equal(result.ok, false, blank);
    assert.match(result.detail, /evals\/a\/case\.yaml has no origin/);
  }
});

test('a why key below another key does not count', () => {
  const result = run({ 'evals/a/case.yaml': `schema_version: "1.1"\nname: one\ncontext:\n  why: nested\n` });
  assert.equal(result.ok, false);
});

test('a repository with no case inspects nothing and fails', () => {
  const result = run({ 'README.md': 'x\n' });
  assert.equal(result.ok, false);
  assert.match(result.detail, /inspected nothing/);
});
