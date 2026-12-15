import { assertNoProblems } from '../lib/report.mjs';
import { ROUTE_EFFORTS_BY_MODEL } from '#shared-values';
import { NAMED_KINDS, ROUTES_FILE, routeTable, sectionLines } from '../lib/route-table.mjs';

const ORCHESTRATOR = 'agents/orchestrator.md';
const EFFORT_NAMES = new Set([...Object.values(ROUTE_EFFORTS_BY_MODEL).flat(), 'max']);

const namesRoutePart = ([, model, effort]) => Object.hasOwn(ROUTE_EFFORTS_BY_MODEL, model) || EFFORT_NAMES.has(effort);

function pairErrors(model, effort) {
  const models = Object.keys(ROUTE_EFFORTS_BY_MODEL);
  if (!models.includes(model)) return [`model ${model} is not one of ${models.join(', ')}`];
  const efforts = ROUTE_EFFORTS_BY_MODEL[model];
  return efforts.includes(effort) ? [] : [`effort ${effort} is not one of ${efforts.join(', ')} for ${model}`];
}

function rowErrors({ start }) {
  const cells = String(start).split('/');
  if (cells.length !== 2) return [`start ${start} is not model/effort`];
  return pairErrors(...cells);
}

function escalateProblems(lines) {
  const text = sectionLines(lines, '## Escalate').join(' ');
  return [...text.matchAll(/\b([a-z]+)\/([a-z]+)\b/g)]
    .filter(namesRoutePart)
    .flatMap(([pair, model, effort]) => pairErrors(model, effort).map((error) => `${ORCHESTRATOR} Escalate: ${error} in ${pair}`));
}

function ladderProblems(ladder) {
  const pairs = Array.isArray(ladder) ? ladder.map(String) : [];
  const models = Object.keys(ROUTE_EFFORTS_BY_MODEL);
  return [
    ...pairs.map((pair) => pair.split('/')[0]).filter((model) => !models.includes(model)).map((model) => `${ROUTES_FILE} ladder: model ${model} is not one of ${models.join(', ')}`),
    ...models.flatMap((model) => {
      const efforts = pairs.filter((pair) => pair.startsWith(`${model}/`)).map((pair) => pair.split('/')[1]);
      const expected = ROUTE_EFFORTS_BY_MODEL[model];
      return efforts.join() === expected.join() ? [] : [`${ROUTES_FILE} ladder: efforts of ${model} are ${efforts.join(', ') || 'none'}, not ${expected.join(', ')} of shared-values.mjs`];
    })
  ];
}

function domainProblems(lines, domains) {
  const sentence = sectionLines(lines, '## Route').join('\n').match(/Its domain is one of ([^.]+?), listed from/);
  if (!sentence) return [`${ORCHESTRATOR} has no "Its domain is one of" sentence under ## Route`];
  const listed = sentence[1].split(/,? or |, /);
  return listed.join() === domains.join() ? [] : [`${ORCHESTRATOR}: domains ${listed.join(', ')} differ from ${ROUTES_FILE} domains ${domains.join(', ')}`];
}

function ruleProblems(rules, traits, ladder, lines) {
  const route = sectionLines(lines, '## Route').join(' ');
  const models = Object.keys(ROUTE_EFFORTS_BY_MODEL);
  const known = new Set([...Object.keys(traits), 'risky']);
  return [
    ...Object.keys(traits).filter((key) => !route.includes(`\`${key}\``)).map((key) => `${ORCHESTRATOR}: ## Route does not name trait "${key}"`),
    ...rules.flatMap((rule) => [
      ...[...(rule.when ?? []), ...(rule.unless ?? [])].filter((word) => !known.has(word)).map((word) => `${ROUTES_FILE} rule ${rule.id}: unknown trait "${word}"`),
      ...(models.includes(rule.model) ? [] : [`${ROUTES_FILE} rule ${rule.id}: model ${rule.model} is not one of ${models.join(', ')}`]),
      ...(ladder.includes(rule.floor) ? [] : [`${ROUTES_FILE} rule ${rule.id}: floor ${rule.floor} is not on the ladder`])
    ])
  ];
}

function rowProblems(kinds, domains, lines) {
  const route = sectionLines(lines, '## Route').join(' ');
  return [
    ...kinds.flatMap((entry) => rowErrors(entry).map((error) => `${ROUTES_FILE} row "${entry.kind}": ${error}`)),
    ...NAMED_KINDS.filter((kind) => !kinds.some((entry) => entry.kind === kind)).map((kind) => `${ROUTES_FILE}: no row "${kind}", which scripts/route-memory.mjs names`),
    ...kinds.filter(({ kind }) => !route.includes(kind)).map(({ kind }) => `${ORCHESTRATOR}: ## Route does not name "${kind}"`),
    ...domainProblems(lines, domains)
  ];
}

function tableProblems(root, lines) {
  let table;
  try {
    table = routeTable(root);
  } catch (error) {
    return [`${ROUTES_FILE}: ${error.message}`];
  }
  if (!Array.isArray(table.kinds) || table.kinds.length === 0) return [`${ROUTES_FILE}: no kinds`];
  return [...ladderProblems(table.ladder), ...rowProblems(table.kinds, table.domains ?? [], lines), ...ruleProblems(table.rules ?? [], table.traits ?? {}, table.ladder ?? [], lines), ...escalateProblems(lines)];
}

export function checkRoutingTable(report, repository) {
  const agents = repository.markdownIn('agents');
  const orchestrator = repository.join(ORCHESTRATOR);
  const problems = agents.includes(orchestrator) ? tableProblems(repository.root, repository.lines(orchestrator)) : [`${ORCHESTRATOR} not found`];
  assertNoProblems(report, problems, agents.length, 'routing table', 'every route names a model and an effort');
}
