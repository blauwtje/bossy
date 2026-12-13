import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRoutingTable } from '../scripts/checks/routing-table.mjs';
import { checkOutcome } from './check-outcome.mjs';

const FILE = 'agents/orchestrator.md';
const ROUTES = 'scripts/lib/routes.json';
const NAMED_KINDS = ['Find a file or a fact', 'Read and summarise many files', 'Answer from the web or docs', 'Check the finished work', 'Diagnose an unknown failure', 'Diagnose at a critical boundary or decide an architecture'];
const namedRows = NAMED_KINDS.map((kind) => [kind, 'opus', 'high']);

const row = (...cells) => cells;
const orchestrator = (kinds, escalate = 'Text.') => `# O\n\n## Route\n\nKind is one of: ${kinds.join('; ')}.\n\n## Escalate\n\n${escalate}\n`;
const tree = (rows, escalate) => {
  const all = [...rows, ...namedRows];
  return { [FILE]: orchestrator(all.map(([kind]) => kind), escalate), [ROUTES]: JSON.stringify(all) };
};
const badRow = (...cells) => tree([row('Good one', 'opus', 'low'), row('Zebra task', ...cells)]);
const withRoutes = (text) => ({ [FILE]: orchestrator([]), [ROUTES]: text });

test('every model and effort passes', () => {
  const rows = [
    row('A', 'haiku', 'low'),
    row('B', 'sonnet', 'medium'),
    row('C', 'opus', 'high'),
    row('D', 'opus', 'xhigh')
  ];
  const result = checkOutcome(checkRoutingTable, tree(rows, 'Move up: haiku/low, sonnet/high, opus/high.'));
  assert.equal(result.ok, true, result.detail);
});

test('a path or another slash in the escalation line is not read as model/effort', () => {
  const escalate = 'Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/route-memory.mjs" next` after a read/write failure.';
  const result = checkOutcome(checkRoutingTable, tree([row('A', 'opus', 'low')], escalate));
  assert.equal(result.ok, true, result.detail);
});

const BAD = {
  'model inherit': [badRow('inherit', 'low'), /row "Zebra task": model inherit is not one of/],
  'an effort outside the list': [badRow('opus', 'ultra'), /row "Zebra task": effort ultra is not one of/],
  'effort max': [badRow('opus', 'max'), /row "Zebra task": effort max is not one of/],
  'effort xhigh on sonnet': [badRow('sonnet', 'xhigh'), /row "Zebra task": effort xhigh is not one of/],
  'effort xhigh on haiku': [badRow('haiku', 'xhigh'), /row "Zebra task": effort xhigh is not one of/],
  'xhigh on sonnet in the escalation line': [tree([row('A', 'opus', 'low')], 'Move up: sonnet/xhigh.'), /Escalate: effort xhigh is not one of/],
  'model fable': [badRow('fable', 'high'), /row "Zebra task": model fable is not one of/],
  'fable in the escalation line': [tree([row('A', 'opus', 'low')], 'Move up: sonnet/high, fable/high.'), /Escalate: model fable is not one of/],
  'max in the escalation line': [tree([row('A', 'opus', 'low')], 'Move up: sonnet/high, opus/max.'), /Escalate: effort max is not one of/],
  'the wrong column count': [badRow('opus', 'low', 'why'), /row "Zebra task": has 4 columns, not 3/],
  'no routes file': [{ [FILE]: orchestrator([]) }, /scripts\/lib\/routes\.json: .*ENOENT/],
  'routes that are not JSON': [withRoutes('| A | opus | low |'), /scripts\/lib\/routes\.json: .*JSON/],
  'no rows': [withRoutes('[]'), /scripts\/lib\/routes\.json: no rows/],
  'a kind the Route section does not name': [{ ...badRow('opus', 'low'), [FILE]: orchestrator(['Good one', ...NAMED_KINDS]) }, /agents\/orchestrator\.md: ## Route does not name "Zebra task"/],
  'a kind route-memory names missing from the table': [{ ...withRoutes('[["A", "opus", "low"]]'), [FILE]: orchestrator(['A']) }, /no row "Diagnose an unknown failure", which scripts\/route-memory\.mjs names/],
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
