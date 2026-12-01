import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkScriptSyntax } from '../scripts/checks/script-syntax.mjs';
import { failures } from './check-outcome.mjs';

test('a parsing module passes', () => {
  assert.deepEqual(failures(checkScriptSyntax, { 'scripts/a.mjs': 'export const a = 1;\n' }), []);
});

test('a broken module fails with its path', () => {
  const [failure] = failures(checkScriptSyntax, {
    'scripts/a.mjs': 'export const a = 1;\n',
    'scripts/broken.mjs': 'export const = ;\n'
  });
  assert.match(failure.detail, /scripts\/broken\.mjs: /);
  assert.doesNotMatch(failure.detail, /scripts\/a\.mjs/);
});
