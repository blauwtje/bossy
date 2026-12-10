import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRoutingTable } from '../scripts/checks/routing-table.mjs';
import { checkOutcome } from './check-outcome.mjs';

const FILE = 'agents/orchestrator.md';
const HEADER = '| Task | Model | Effort |\n|---|---|---|';
const NAMED_KINDS = ['Find a file or a fact', 'Read and summarise many files', 'Answer from the web or docs', 'Check the finished work', 'Diagnose an unknown failure', 'Diagnose at a critical boundary or decide an architecture'];
const namedRows = NAMED_KINDS.map((kind) => `| ${kind} | opus | high |`);

const row = (kind, model, effort) => `| ${kind} | ${model} | ${effort} |`;
const orchestrator = (rows, escalate = 'Text.') => `# O\n\n## Route\n\nPass both.\n\n${HEADER}\n${[...rows, ...namedRows].join('\n')}\n\n## Escalate\n\n${escalate}\n`;
const badRow = (...cells) => ({ [FILE]: orchestrator([row('Good one', 'opus', 'low'), row('Zebra task', ...cells)]) });

test('every model and effort passes, with another table elsewhere', () => {
  const rows = [
    row('A', 'haiku', 'low'),
    row('B', 'sonnet', 'medium'),
    row('C', 'opus', 'high'),
    row('D', 'opus', 'xhigh')
  ];
  const result = checkOutcome(checkRoutingTable, { [FILE]: `${orchestrator(rows, 'Move up: haiku/low, sonnet/high, opus/high.')}
## Notes

| X | Y |
|---|---|
| z | w |
` });
  assert.equal(result.ok, true, result.detail);
});

const BAD = {
  'model inherit': [badRow('inherit', 'low'), /row "Zebra task": model inherit is not one of/],
  'an effort outside the list': [badRow('opus', 'ultra'), /row "Zebra task": effort ultra is not one of/],
  'effort max': [badRow('opus', 'max'), /row "Zebra task": effort max is not one of/],
  'effort xhigh on sonnet': [badRow('sonnet', 'xhigh'), /row "Zebra task": effort xhigh is not one of/],
  'effort xhigh on haiku': [badRow('haiku', 'xhigh'), /row "Zebra task": effort xhigh is not one of/],
  'xhigh on sonnet in the escalation line': [{ [FILE]: orchestrator([row('A', 'opus', 'low')], 'Move up: sonnet/xhigh.') }, /Escalate: effort xhigh is not one of/],
  'model fable': [badRow('fable', 'high'), /row "Zebra task": model fable is not one of/],
  'fable in the escalation line': [{ [FILE]: orchestrator([row('A', 'opus', 'low')], 'Move up: sonnet/high, fable/high.') }, /Escalate: model fable is not one of/],
  'max in the escalation line': [{ [FILE]: orchestrator([row('A', 'opus', 'low')], 'Move up: sonnet/high, opus/max.') }, /Escalate: effort max is not one of/],
  'the wrong column count': [{ [FILE]: '# O\n\n## Route\n\n| A | B | C | D |\n|---|---|---|---|\n| Zebra task | opus | low | why |\n' }, /row "Zebra task": has 4 columns, not 3/],
  'no Route heading': [{ [FILE]: `# O

## Other

${HEADER}
${row('A', 'opus', 'low')}
` }, /no table with rows under ## Route/],
  'no table': [{ [FILE]: '# O\n\n## Route\n\nNo table.\n' }, /no table with rows under ## Route/],
  'a header and no rows': [{ [FILE]: '# O\n\n## Route\n\n' + HEADER + '\n' }, /no table with rows/],
  'a kind route-memory names missing from the table': [{ [FILE]: orchestrator([row('Good one', 'opus', 'low')]).replace('| Diagnose an unknown failure | opus | high |\n', '') }, /no row "Diagnose an unknown failure", which scripts\/route-memory\.mjs names/],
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
