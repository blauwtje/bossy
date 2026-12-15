import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSharedConstants } from '../scripts/checks/shared-constants.mjs';
import { checkOutcome } from './check-outcome.mjs';

const run = (files) => checkOutcome(checkSharedConstants, files);

test('the same constant in two scripts fails and names both lines', () => {
  const result = run({ 'scripts/a.mjs': 'const LIMIT = 5;\n', 'scripts/lib/b.mjs': '\nexport const LIMIT = 5;\n' });
  assert.equal(result.ok, false);
  assert.match(result.detail, /scripts\/a\.mjs:1 and scripts\/lib\/b\.mjs:2 both define LIMIT = 5; export it from one/);
});

test('one name with two values passes', () => {
  const result = run({ 'scripts/a.mjs': "const USAGE = 'a';\n", 'scripts/b.mjs': "const USAGE = 'b';\n" });
  assert.equal(result.ok, true, result.detail);
});

test('a local constant and a test file do not count', () => {
  const result = run({
    'scripts/a.mjs': 'const LIMIT = 5;\n',
    'scripts/b.mjs': 'function f() {\n  const LIMIT = 5;\n  return LIMIT;\n}\n',
    'tests/a.test.mjs': 'const LIMIT = 5;\n'
  });
  assert.equal(result.ok, true, result.detail);
});
