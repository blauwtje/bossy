import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPluginShape } from '../scripts/checks/plugin-shape.mjs';
import { checkOutcome } from './check-outcome.mjs';

const GOOD_AGENT = '---\nname: helper\n---\n\n# Helper\n\nYou are a helper.\n\n```text\nDONE\n```\n';
const GOOD = {
  'README.md': '# R\n\n[helper](agents/helper.md)\n',
  'agents/helper.md': GOOD_AGENT
};

const run = (changes) => checkOutcome(checkPluginShape, { ...GOOD, ...changes });

test('an agent in the standard shape passes', () => {
  const result = run({});
  assert.equal(result.ok, true, result.detail);
});

test('an agent with no title or report example fails', () => {
  const result = run({ 'agents/helper.md': '---\nname: helper\n---\n\nYou are a helper.\n' });
  assert.match(result.detail, /agents\/helper\.md does not open with a # title/);
  assert.match(result.detail, /agents\/helper\.md holds no report example/);
});

test('an agent the README does not link fails', () => {
  const result = run({ 'README.md': '# R\n' });
  assert.match(result.detail, /README\.md does not link agents\/helper\.md/);
});

test('a path only in a code span does not count as a link', () => {
  const result = run({ 'README.md': '# R\n\n`agents/helper.md`\n' });
  assert.match(result.detail, /README\.md does not link agents\/helper\.md/);
});

test('a script outside scripts/ and tests/ fails', () => {
  const result = run({ 'src/bad.mjs': 'export const a = 1;\n' });
  assert.match(result.detail, /src\/bad\.mjs is a script outside scripts\/ and tests\//);
});

test('a hidden test of an eval case passes, a script elsewhere in evals/ fails', () => {
  const result = run({ 'evals/late/hidden/fees.test.mjs': 'export const a = 1;\n', 'evals/late/helper.mjs': 'export const a = 1;\n' });
  assert.doesNotMatch(result.detail, /fees\.test\.mjs/);
  assert.match(result.detail, /evals\/late\/helper\.mjs is a script outside scripts\/ and tests\//);
});
