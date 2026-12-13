import { assertNoProblems } from '../lib/report.mjs';
import { ROUTE_EFFORTS_BY_MODEL } from '#shared-values';
import { NAMED_KINDS, ROUTES_FILE, routeRows, sectionLines } from '../lib/route-table.mjs';

const ORCHESTRATOR = 'agents/orchestrator.md';
const COLUMNS = 3;
const EFFORT_NAMES = new Set([...Object.values(ROUTE_EFFORTS_BY_MODEL).flat(), 'max']);

const namesRoutePart = ([, model, effort]) => Object.hasOwn(ROUTE_EFFORTS_BY_MODEL, model) || EFFORT_NAMES.has(effort);

function pairErrors(model, effort) {
  const models = Object.keys(ROUTE_EFFORTS_BY_MODEL);
  if (!models.includes(model)) return [`model ${model} is not one of ${models.join(', ')}`];
  const efforts = ROUTE_EFFORTS_BY_MODEL[model];
  return efforts.includes(effort) ? [] : [`effort ${effort} is not one of ${efforts.join(', ')} for ${model}`];
}

function rowErrors(cells) {
  if (cells?.length !== COLUMNS) return [`has ${cells?.length} columns, not ${COLUMNS}`];
  return pairErrors(cells[1], cells[2]);
}

function escalateProblems(lines) {
  const text = sectionLines(lines, '## Escalate').join(' ');
  return [...text.matchAll(/\b([a-z]+)\/([a-z]+)\b/g)]
    .filter(namesRoutePart)
    .flatMap(([pair, model, effort]) => pairErrors(model, effort).map((error) => `${ORCHESTRATOR} Escalate: ${error} in ${pair}`));
}

function rowProblems(rows, lines) {
  const route = sectionLines(lines, '## Route').join(' ');
  return [
    ...rows.flatMap((cells) => rowErrors(cells).map((error) => `${ROUTES_FILE} row "${cells?.[0]}": ${error}`)),
    ...NAMED_KINDS.filter((kind) => !rows.some((cells) => cells?.[0] === kind)).map((kind) => `${ROUTES_FILE}: no row "${kind}", which scripts/route-memory.mjs names`),
    ...rows.filter((cells) => !route.includes(cells?.[0])).map((cells) => `${ORCHESTRATOR}: ## Route does not name "${cells?.[0]}"`)
  ];
}

function tableProblems(root, lines) {
  let rows;
  try {
    rows = routeRows(root);
  } catch (error) {
    return [`${ROUTES_FILE}: ${error.message}`];
  }
  if (!Array.isArray(rows) || rows.length === 0) return [`${ROUTES_FILE}: no rows`];
  return [...rowProblems(rows, lines), ...escalateProblems(lines)];
}

export function checkRoutingTable(report, repository) {
  const agents = repository.markdownIn('agents');
  const orchestrator = repository.join(ORCHESTRATOR);
  const problems = agents.includes(orchestrator) ? tableProblems(repository.root, repository.lines(orchestrator)) : [`${ORCHESTRATOR} not found`];
  assertNoProblems(report, problems, agents.length, 'routing table', 'every route names a model and an effort');
}
