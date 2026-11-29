import { assertNoProblems } from '../lib/report.mjs';
import { ROUTE_EFFORTS, ROUTE_MODELS } from '#shared-values';

const ORCHESTRATOR = 'agents/orchestrator.md';
const COLUMNS = 3;

function routeRows(lines) {
  const start = lines.findIndex((line) => line.trim() === '## Route');
  if (start < 0) return [];
  const section = lines.slice(start + 1);
  const end = section.findIndex((line) => line.startsWith('#'));
  return section.slice(0, end < 0 ? undefined : end)
    .filter((line) => line.trim().startsWith('|'))
    .slice(2)
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));
}

function rowErrors(cells) {
  if (cells.length !== COLUMNS) return [`has ${cells.length} columns, not ${COLUMNS}`];
  const [, model, effort] = cells;
  const errors = [];
  if (!ROUTE_MODELS.includes(model)) errors.push(`model ${model} is not one of ${ROUTE_MODELS.join(', ')}`);
  if (!ROUTE_EFFORTS.includes(effort)) errors.push(`effort ${effort} is not one of ${ROUTE_EFFORTS.join(', ')}`);
  return errors;
}

function tableProblems(lines) {
  const rows = routeRows(lines);
  if (rows.length === 0) return [`${ORCHESTRATOR}: no table with rows under ## Route`];
  return rows.flatMap((cells) => rowErrors(cells).map((error) => `${ORCHESTRATOR} row "${cells[0]}": ${error}`));
}

export function checkRoutingTable(report, repository) {
  const agents = repository.markdownIn('agents');
  const orchestrator = repository.join(ORCHESTRATOR);
  const problems = agents.includes(orchestrator) ? tableProblems(repository.lines(orchestrator)) : [`${ORCHESTRATOR} not found`];
  assertNoProblems(report, problems, agents.length, 'routing table', 'every route names a model and an effort');
}
