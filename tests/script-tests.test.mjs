import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkScriptTests } from '../scripts/checks/script-tests.mjs';
import { failures } from './check-outcome.mjs';

test('a script named in a test passes', () => {
  assert.deepEqual(failures(checkScriptTests, {
    'scripts/checks/a.mjs': 'export const a = 1;\n',
    'tests/a.test.mjs': "import '../scripts/checks/a.mjs';\n"
  }), []);
});

test('a script no test names fails with its path', () => {
  const [failure, ...others] = failures(checkScriptTests, {
    'scripts/checks/a.mjs': 'export const a = 1;\n',
    'scripts/checks/b.mjs': 'export const b = 1;\n',
    'tests/a.test.mjs': "import '../scripts/checks/a.mjs';\n"
  });
  assert.match(failure.detail, /scripts\/checks\/b\.mjs/);
  assert.doesNotMatch(failure.detail, /scripts\/checks\/a\.mjs/);
  assert.equal(others.length, 0);
});

test('a check named only inside a string fails', () => {
  const [failure] = failures(checkScriptTests, {
    'scripts/checks/a.mjs': 'export const a = 1;\n',
    'tests/a.test.mjs': "const name = 'scripts/checks/a.mjs';\n"
  });
  assert.match(failure.detail, /scripts\/checks\/a\.mjs has no test/);
});

test('a script under scripts/lib needs no test', () => {
  assert.deepEqual(failures(checkScriptTests, {
    'scripts/a.mjs': 'export const a = 1;\n',
    'scripts/lib/helper.mjs': 'export const helper = 1;\n',
    'tests/a.test.mjs': "import '../scripts/a.mjs';\n"
  }), []);
});

test('a tree with no script fails as inspecting nothing', () => {
  const [failure] = failures(checkScriptTests, {});
  assert.match(failure.detail, /inspected nothing/);
});
