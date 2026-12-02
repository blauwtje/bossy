import { basename } from 'node:path';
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
const TOOL = /[^,\s(]+(?:\([^)]*\))?/g;
const SPAWN_TOOL = /^(?:Agent|Task)(?:\((.*)\))?$/;
const HOLDER_TOOLS = ['Read', 'Glob', 'Grep', 'Poll', 'Edit', 'Write', 'Bash', 'EnterWorktree'];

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
  if (!fields.has('tools')) errors.push('tools is required');
  const model = fields.get('model');
  if (model === undefined) errors.push('model is required');
  else if (model === 'inherit') errors.push('model must not be inherit');
  return errors;
}

function parseTools(fields) {
  const tools = (fields.get('tools') ?? '').match(TOOL) ?? [];
  const spawns = tools.map((tool) => SPAWN_TOOL.exec(tool)).filter(Boolean);
  const listed = spawns.flatMap(([, list]) => (list?.split(',') ?? []).map((name) => name.trim()));
  return { tools, spawns, listed };
}

function spawnErrors({ tools, spawns, listed }, agentNames) {
  if (spawns.length === 0) return [];
  const errors = [];
  if (spawns.some(([, list]) => list === undefined)) errors.push('list Agent only as Agent(<names>)');
  for (const name of listed) {
    if (!name.startsWith('exo:')) errors.push(`Agent(${name}) must name exo:<agent>`);
    else if (!agentNames.includes(name.slice('exo:'.length))) errors.push(`Agent(${name}) names no agent in agents/`);
  }
  for (const tool of tools) {
    if (!SPAWN_TOOL.test(tool) && !HOLDER_TOOLS.includes(tool)) errors.push(`an Agent holder must not have ${tool}`);
  }
  return errors;
}

function agentErrors(repository, { file, name, values, errors }, context) {
  const prefix = repository.relative(file);
  if (errors.length > 0) return prefixErrors(prefix, errors);
  const held = parseTools(values);
  const listedErrors = held.spawns.length > 0 && context.listed.has(`exo:${name}`) ? [`${name} is listed in an Agent(...) list and must not hold Agent`] : [];
  return prefixErrors(prefix, [
    ...missingFieldErrors(values), ...nameErrors(values), ...valueErrors(values),
    ...spawnErrors(held, context.names), ...listedErrors
  ]);
}

function styleErrors(repository, file) {
  const { errors } = readFrontmatter(repository.lines(file), { keys: STYLE_FIELDS });
  return prefixErrors(repository.relative(file), errors);
}

export function checkAgentFrontmatter(report, repository) {
  const agents = repository.markdownIn('agents').map((file) => ({
    file, name: basename(file, '.md'), ...readFrontmatter(repository.lines(file), { keys: AGENT_FIELDS })
  }));
  const styles = repository.markdownIn('output-styles');
  const context = { names: agents.map(({ name }) => name), listed: new Set(agents.flatMap(({ values }) => parseTools(values).listed)) };
  const errors = [
    ...agents.flatMap((agent) => agentErrors(repository, agent, context)),
    ...styles.flatMap((file) => styleErrors(repository, file))
  ];
  assertNoProblems(report, errors, agents.length + styles.length, 'Agent and output style frontmatter', 'every agent and output style uses the documented frontmatter');
}
