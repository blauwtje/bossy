import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkEmDash } from '../scripts/checks/em-dash.mjs';
import { checkOutcome } from './check-outcome.mjs';

const EM_DASH = String.fromCodePoint(0x2014);
const run = (files) => checkOutcome(checkEmDash, files);

test('a clean file passes', () => {
  const result = run({ 'a.md': 'plain - text\n' });
  assert.equal(result.ok, true, result.detail);
});

test('an em-dash fails with its path and line', () => {
  const result = run({ 'docs/a.md': `one\ntwo ${EM_DASH} three\n` });
  assert.equal(result.ok, false);
  assert.match(result.detail, /docs\/a\.md:2/);
});
