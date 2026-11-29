import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRoutingTable } from '../scripts/checks/routing-table.mjs';
import { checkOutcome } from './check-outcome.mjs';

const FILE = 'agents/orchestrator.md';
const HEADER = '| Task | Model | Effort |\n|---|---|---|';

const row = (kind, model, effort) => `| ${kind} | ${model} | ${effort} |`;
const orchestrator = (rows) => `# O\n\n## Route\n\nPass both.\n\n${HEADER}\n${rows.join('\n')}\n\n## Escalate\n\nText.\n`;
const badRow = (...cells) => ({ [FILE]: orchestrator([row('Good one', 'opus', 'low'), row('Zebra task', ...cells)]) });

test('every model and effort passes, with another table elsewhere', () => {
  const rows = [
    row('A', 'haiku', 'low'),
    row('B', 'sonnet', 'medium'),
    row('C', 'opus', 'max'),
    row('D', 'fable', 'high')
  ];
  const result = checkOutcome(checkRoutingTable, { [FILE]: `${orchestrator(rows)}
## Notes

| X | Y |
|---|---|
| z | w |
` });
  assert.equal(result.ok, true, result.detail);
});

const BAD = {
  'model inherit': [badRow('inherit', 'low'), /row "Zebra task": model inherit is not one of/],
  'an effort outside the list': [badRow('opus', 'xhigh'), /row "Zebra task": effort xhigh is not one of/],
  'the wrong column count': [{ [FILE]: '# O\n\n## Route\n\n| A | B | C | D |\n|---|---|---|---|\n| Zebra task | opus | low | why |\n' }, /row "Zebra task": has 4 columns, not 3/],
  'no Route heading': [{ [FILE]: `# O

## Other

${HEADER}
${row('A', 'opus', 'low')}
` }, /no table with rows under ## Route/],
  'no table': [{ [FILE]: '# O\n\n## Route\n\nNo table.\n' }, /no table with rows under ## Route/],
  'a header and no rows': [{ [FILE]: orchestrator([]) }, /no table with rows/],
  'a missing orchestrator file': [{ 'agents/other.md': '# Other\n' }, /agents\/orchestrator\.md not found/]
};

for (const [label, [files, pattern]] of Object.entries(BAD)) {
  test(`fails ${label}`, () => {
    const result = checkOutcome(checkRoutingTable, files);
    assert.equal(result.ok, false);
    assert.match(result.detail, pattern);
    assert.doesNotMatch(result.detail, /Good one/);
  });
}
