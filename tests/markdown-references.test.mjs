import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkMarkdownReferences } from '../scripts/checks/markdown-references.mjs';
import { checkOutcome } from './check-outcome.mjs';

const BROKEN = 'See [gone](gone.md).\n';

for (const file of ['skills/a/SKILL.md', 'agents/helper.md', 'output-styles/terse.md']) {
  test(`a broken link in ${file} fails`, () => {
    const result = checkOutcome(checkMarkdownReferences, { [file]: BROKEN });
    assert.equal(result.ok, false);
    assert.match(result.detail, new RegExp(`${file.replace('.', '\\.')}: 'gone\\.md' does not resolve`));
  });
}

test('a resolving link passes', () => {
  const result = checkOutcome(checkMarkdownReferences, { 'agents/helper.md': 'See [more](more.md).\n', 'agents/more.md': '# More\n' });
  assert.equal(result.ok, true, result.detail);
});

test('a backticked home path passes', () => {
  const result = checkOutcome(checkMarkdownReferences, { 'agents/helper.md': 'Write `~/x/MEMORY.md`.\n' });
  assert.equal(result.ok, true, result.detail);
});
