import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRoutingTable } from '../scripts/checks/routing-table.mjs';
import { ROUTE_EFFORTS_BY_MODEL } from '#shared-values';
import { checkOutcome } from './check-outcome.mjs';

const FILE = 'agents/orchestrator.md';
const ROUTES = 'scripts/lib/routes.json';
const NAMED_KINDS = ['Find a file or a fact', 'Read and summarise many files', 'Answer from the web or docs', 'Check the finished work', 'Diagnose an unknown failure', 'Diagnose at a critical boundary or decide an architecture'];
const DOMAINS = ['security', 'data', 'backend', 'infra', 'frontend', 'tests', 'docs', 'other'];
const namedRows = NAMED_KINDS.map((kind) => ({ kind, start: 'opus/high' }));

const row = (kind, model, effort) => ({ kind, start: `${model}/${effort}` });
const DOMAIN_SENTENCE = 'Its domain is one of security, data, backend, infra, frontend, tests, docs or other, listed from costliest mistake to cheapest.';
const orchestrator = (kinds, escalate = 'Text.', domains = DOMAIN_SENTENCE, traits = '') => `# O\n\n## Route\n\nKind is one of: ${kinds.join('; ')}.\n\n${domains}\n\n${traits}\n\n## Escalate\n\n${escalate}\n`;
const LADDER = Object.entries(ROUTE_EFFORTS_BY_MODEL).flatMap(([model, efforts]) => efforts.map((effort) => `${model}/${effort}`));
const routesText = (kinds, domains = DOMAINS, ladder = LADDER, extra = {}) => JSON.stringify({ ladder, domains, kinds, ...extra });
const tree = (rows, escalate) => {
  const all = [...rows, ...namedRows];
  return { [FILE]: orchestrator(all.map(({ kind }) => kind), escalate), [ROUTES]: routesText(all) };
};
const badRow = (...cells) => tree([row('Good one', 'opus', 'low'), row('Zebra task', ...cells)]);
const withRoutes = (text) => ({ [FILE]: orchestrator([]), [ROUTES]: text });
const withDomains = (sentence, domains) => ({ [FILE]: orchestrator(NAMED_KINDS, 'Text.', sentence), [ROUTES]: routesText(namedRows, domains) });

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

test('the domain list may end with an Oxford comma and the file may have CRLF line ends (Decision 7)', () => {
  const files = withDomains(DOMAIN_SENTENCE.replace('docs or other', 'docs, or other'), DOMAINS);
  const crlf = { ...files, [FILE]: files[FILE].replace(/^## Route$/gm, '$&  ').replaceAll('\n', '\r\n') };
  for (const tried of [files, crlf]) {
    const result = checkOutcome(checkRoutingTable, tried);
    assert.equal(result.ok, true, result.detail);
  }
});

test('a path or another slash in the escalation line is not read as model/effort', () => {
  const escalate = 'Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/route-memory.mjs" next` after a read/write failure.';
  const result = checkOutcome(checkRoutingTable, tree([row('A', 'opus', 'low')], escalate));
  assert.equal(result.ok, true, result.detail);
});

const TRAIT_WORDS = { judgment: 'quality', mechanical: 'given' };
const RULE = { id: 'R9', when: ['judgment'], unless: [], model: 'opus', floor: 'opus/medium', says: 'x' };
const withRules = (rules, traits = TRAIT_WORDS, text = '`judgment` and `mechanical`') => ({
  [FILE]: orchestrator(NAMED_KINDS, 'Text.', DOMAIN_SENTENCE, text),
  [ROUTES]: routesText(namedRows, DOMAINS, LADDER, { traits, rules })
});

test('a rule with known traits, model and floor passes (Decision 7)', () => {
  const result = checkOutcome(checkRoutingTable, withRules([RULE, { ...RULE, id: 'R8', when: ['risky'], unless: ['mechanical'] }]));
  assert.equal(result.ok, true, result.detail);
});

const BAD = {
  'a trait key the Route section lacks (Decision 7)': [withRules([RULE], TRAIT_WORDS, '`judgment` only'), /agents\/orchestrator\.md: ## Route does not name trait "mechanical"/],
  'a rule that names an unknown trait (Decision 7)': [withRules([{ ...RULE, when: ['sparkly'] }]), /rule R9: unknown trait "sparkly"/],
  'a rule that names an unknown trait in unless (Decision 7)': [withRules([{ ...RULE, unless: ['sparkly'] }]), /rule R9: unknown trait "sparkly"/],
  'a rule with an unknown model (Decision 7)': [withRules([{ ...RULE, model: 'fable' }]), /rule R9: model fable is not one of/],
  'a rule with a floor off the ladder (Decision 7)': [withRules([{ ...RULE, floor: 'sonnet/xhigh' }]), /rule R9: floor sonnet\/xhigh is not on the ladder/],
  'model inherit': [badRow('inherit', 'low'), /row "Zebra task": model inherit is not one of/],
  'an effort outside the list': [badRow('opus', 'ultra'), /row "Zebra task": effort ultra is not one of/],
  'effort max': [badRow('opus', 'max'), /row "Zebra task": effort max is not one of/],
  'effort xhigh on sonnet': [badRow('sonnet', 'xhigh'), /row "Zebra task": effort xhigh is not one of/],
  'effort xhigh on haiku': [badRow('haiku', 'xhigh'), /row "Zebra task": effort xhigh is not one of/],
  'xhigh on sonnet in the escalation line': [tree([row('A', 'opus', 'low')], 'Move up: sonnet/xhigh.'), /Escalate: effort xhigh is not one of/],
  'model fable': [badRow('fable', 'high'), /row "Zebra task": model fable is not one of/],
  'fable in the escalation line': [tree([row('A', 'opus', 'low')], 'Move up: sonnet/high, fable/high.'), /Escalate: model fable is not one of/],
  'max in the escalation line': [tree([row('A', 'opus', 'low')], 'Move up: sonnet/high, opus/max.'), /Escalate: effort max is not one of/],
  'a start that is not model/effort': [{ ...tree([]), [ROUTES]: routesText([...namedRows, { kind: 'Zebra task', start: 'opus' }]), [FILE]: orchestrator([...NAMED_KINDS, 'Zebra task']) }, /row "Zebra task": start opus is not model\/effort/],
  'no routes file': [{ [FILE]: orchestrator([]) }, /scripts\/lib\/routes\.json: .*ENOENT/],
  'routes that are not JSON': [withRoutes('| A | opus | low |'), /scripts\/lib\/routes\.json: .*JSON/],
  'no rows': [withRoutes(routesText([])), /scripts\/lib\/routes\.json: no kinds/],
  'a kind the Route section does not name': [{ ...badRow('opus', 'low'), [FILE]: orchestrator(['Good one', ...NAMED_KINDS]) }, /agents\/orchestrator\.md: ## Route does not name "Zebra task"/],
  'a kind route-memory names missing from the table': [{ ...withRoutes(routesText([{ kind: 'A', start: 'opus/low' }])), [FILE]: orchestrator(['A']) }, /no row "Diagnose an unknown failure", which scripts\/route-memory\.mjs names/],
  'a domain the orchestrator lacks (Decision 7)': [withDomains(DOMAIN_SENTENCE, [...DOMAINS, 'mobile']), /agents\/orchestrator\.md: domains .* differ from scripts\/lib\/routes\.json domains/],
  'no domain sentence in the orchestrator': [withDomains('No list here.', DOMAINS), /has no "Its domain is one of" sentence under ## Route/],
  'a ladder missing an effort of a model (Decision 8)': [{ ...tree([]), [ROUTES]: routesText(namedRows, DOMAINS, LADDER.filter((pair) => pair !== 'opus/low')) }, /scripts\/lib\/routes\.json ladder: .*opus/],
  'a ladder pair of an unknown model (Decision 8)': [{ ...tree([]), [ROUTES]: routesText(namedRows, DOMAINS, [...LADDER, 'fable/high']) }, /scripts\/lib\/routes\.json ladder: .*fable/],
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
