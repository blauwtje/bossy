import { ALLOWED_EFFORT, MODEL_RULE, isAllowedModel } from '#shared-values';
import { readFrontmatter } from '../lib/frontmatter.mjs';

const AGENT_FIELDS = [
  'name', 'description', 'model', 'effort', 'maxTurns', 'autoCompactWindow', 'tools', 'disallowedTools',
  'skills', 'memory', 'background', 'omitClaudeMd', 'isolation', 'color', 'experimental'
];
const STYLE_FIELDS = ['name', 'description', 'keep-coding-instructions', 'force-for-plugin'];
const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'cyan'];
const NAME_LIMIT = 256;
const POSITIVE_INTEGER = /^[1-9]\d*$/;

function identityErrors(fields) {
  const errors = [];
  for (const key of ['name', 'description']) if (!fields.get(key)) errors.push(`missing ${key}`);
  const name = fields.get('name') ?? '';
  if (name.length > NAME_LIMIT) errors.push(`name is over ${NAME_LIMIT} characters`);
  if (name.includes(':') || name.startsWith('-')) errors.push('name must not hold a colon or start with a dash');
  return errors;
}

function valueErrors(fields) {
  const errors = [];
  const model = fields.get('model');
  if (model !== undefined && !isAllowedModel(model)) {
    errors.push(`model must be ${MODEL_RULE}`);
  }
  const effort = fields.get('effort');
  if (effort !== undefined && !ALLOWED_EFFORT.includes(effort)) errors.push(`effort must be one of ${ALLOWED_EFFORT.join(', ')}`);
  if (!COLORS.includes(fields.get('color'))) errors.push(`color must be one of ${COLORS.join(', ')}`);
  const turns = fields.get('maxTurns');
  if (turns !== undefined && !POSITIVE_INTEGER.test(turns)) errors.push('maxTurns must be a positive integer');
  return errors;
}

function fileErrors(repository, file, keys, strict) {
  const { values, errors } = readFrontmatter(repository.lines(file), { keys });
  const all = [...errors, ...(strict && errors.length === 0 ? [...identityErrors(values), ...valueErrors(values)] : [])];
  return all.map((message) => `${repository.relative(file)}: ${message}`);
}

function markdownIn(repository, folder) {
  return repository.walk(repository.join(folder), (full) => full.endsWith('.md'));
}

export function checkAgentFrontmatter(report, repository) {
  const errors = [
    ...markdownIn(repository, 'agents').flatMap((file) => fileErrors(repository, file, AGENT_FIELDS, true)),
    ...markdownIn(repository, 'output-styles').flatMap((file) => fileErrors(repository, file, STYLE_FIELDS, false))
  ];
  report.assert(
    errors.length === 0,
    'Agent and output style frontmatter',
    { pass: 'every agent and output style uses the documented frontmatter', fail: errors.join('; ') }
  );
}
