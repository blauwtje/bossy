import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkOtherPluginNames } from '../scripts/checks/other-plugin-names.mjs';
import { checkOutcome } from './check-outcome.mjs';

const decode = (encoded) => Buffer.from(encoded, 'base64').toString('utf8');
const NAME = decode('c3VwZXJwb3dlcnM=');
const SHORT_NAME = decode('cnRr');

test('passes files that name no other plugin', () => {
  const result = checkOutcome(checkOtherPluginNames, { 'README.md': 'bossy leads. A shortkey or a startkit is no plugin name.' });
  assert.equal(result.ok, true, result.detail);
});

test('fails on a name in any case and gives the file and line', () => {
  const result = checkOutcome(checkOtherPluginNames, { 'docs-page.md': `first line\nlike ${NAME.toUpperCase()} does` });
  assert.equal(result.ok, false);
  assert.match(result.detail, /docs-page\.md:2/);
});

test('fails on a short name between punctuation', () => {
  const result = checkOutcome(checkOtherPluginNames, { 'scripts/a.mjs': `const tool = '${SHORT_NAME}-proxy';` });
  assert.equal(result.ok, false);
  assert.match(result.detail, /scripts\/a\.mjs:1/);
});

test('fails on a name in a file path', () => {
  const result = checkOutcome(checkOtherPluginNames, { [`evals/${NAME}-case.md`]: 'clean' });
  assert.equal(result.ok, false);
});
