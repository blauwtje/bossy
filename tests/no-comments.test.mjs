import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkNoComments } from '../scripts/checks/no-comments.mjs';
import { checkOutcome } from './check-outcome.mjs';

const run = (files) => checkOutcome(checkNoComments, files);

test('code without a comment line passes', () => {
  const result = run({ 'scripts/a.mjs': 'const url = "http://x"; // trailing\nexport const a = 1;\n' });
  assert.equal(result.ok, true, result.detail);
});

test('a line comment fails with its path and line', () => {
  const result = run({ 'scripts/a.mjs': 'const a = 1;\n  // why\n' });
  assert.equal(result.ok, false);
  assert.match(result.detail, /scripts\/a\.mjs:2/);
});

test('a block comment opener fails in tests too', () => {
  const result = run({ 'tests/a.test.mjs': '\t/* note */\n' });
  assert.match(result.detail, /tests\/a\.test\.mjs:1/);
});

test('a shebang passes', () => {
  const result = run({ 'scripts/a.mjs': '#!/usr/bin/env node\nconst a = 1;\n' });
  assert.equal(result.ok, true, result.detail);
});

test('a comment outside scripts and tests passes', () => {
  const result = run({ 'src/a.mjs': '// why\n', 'scripts/b.mjs': 'export const b = 1;\n' });
  assert.equal(result.ok, true, result.detail);
});
