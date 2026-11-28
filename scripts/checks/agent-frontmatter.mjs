import { assertNoProblems, prefixErrors } from '../lib/report.mjs';
import { readFrontmatter } from '../lib/frontmatter.mjs';
import { missingFieldErrors, modelAndEffortErrors } from '#shared-values';

const AGENT_FIELDS = [
  'name', 'description', 'model', 'effort', 'maxTurns', 'autoCompactWindow', 'tools', 'disallowedTools',
  'skills', 'memory', 'background', 'omitClaudeMd', 'isolation', 'color', 'experimental'
];
const STYLE_FIELDS = ['name', 'description', 'keep-coding-instructions', 'force-for-plugin'];
const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'cyan'];
const NAME_LIMIT = 256;
const POSITIVE_INTEGER = /^[1-9]\d*$/;

function nameErrors(fields) {
  const errors = [];
  const name = fields.get('name') ?? '';
  if (name.length > NAME_LIMIT) errors.push(`name is over ${NAME_LIMIT} characters`);
  if (name.includes(':') || name.startsWith('-')) errors.push('name must not hold a colon or start with a dash');
  return errors;
}

function valueErrors(fields) {
  const errors = modelAndEffortErrors(fields);
  if (!COLORS.includes(fields.get('color'))) errors.push(`color must be one of ${COLORS.join(', ')}`);
  const turns = fields.get('maxTurns');
  if (turns !== undefined && !POSITIVE_INTEGER.test(turns)) errors.push('maxTurns must be a positive integer');
  return errors;
}

function agentErrors(repository, file) {
  const { values, errors } = readFrontmatter(repository.lines(file), { keys: AGENT_FIELDS });
  const messages = errors.length === 0
    ? [...missingFieldErrors(values), ...nameErrors(values), ...valueErrors(values)]
    : errors;
  return prefixErrors(repository.relative(file), messages);
}

function styleErrors(repository, file) {
  const { errors } = readFrontmatter(repository.lines(file), { keys: STYLE_FIELDS });
  return prefixErrors(repository.relative(file), errors);
}

export function checkAgentFrontmatter(report, repository) {
  const agents = repository.markdownIn('agents');
  const styles = repository.markdownIn('output-styles');
  const errors = [
    ...agents.flatMap((file) => agentErrors(repository, file)),
    ...styles.flatMap((file) => styleErrors(repository, file))
  ];
  assertNoProblems(report, errors, agents.length + styles.length, 'Agent and output style frontmatter', 'every agent and output style uses the documented frontmatter');
}
