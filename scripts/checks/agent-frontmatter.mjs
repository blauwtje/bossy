import { basename } from 'node:path';
import { assertNoProblems, prefixErrors } from '../lib/report.mjs';
import { readFrontmatter } from '../lib/frontmatter.mjs';
import { missingFieldErrors, modelAndEffortErrors } from '#shared-values';

const AGENT_FIELDS = [
  'name', 'description', 'model', 'effort', 'maxTurns', 'autoCompactWindow', 'tools', 'disallowedTools',
  'skills', 'memory', 'background', 'omitClaudeMd', 'isolation', 'color', 'experimental'
];
const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'cyan'];
const NAME_LIMIT = 256;
const POSITIVE_INTEGER = /^[1-9]\d*$/;
const TOOL = /[^,\s(]+(?:\([^)]*\))?/g;
const SPAWN_TOOL = /^(?:Agent|Task)(?:\((.*)\))?$/;
const CAP_WITH_FILE = /2,000 tokens.*\bfile\b|\bfile\b.*2,000 tokens/;
const ONE_LANGUAGE = /\bone language\b/i;
const TIERS = ['Intern', 'Junior', 'Senior'];
const OLD_TIER = /\bEngineer\b/;
const HOLDER_TOOLS = ['Read', 'Glob', 'Grep', 'Poll', 'Edit', 'Write', 'Bash', 'EnterWorktree', 'Skill'];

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
    if (!name.startsWith('bossy:')) errors.push(`Agent(${name}) must name bossy:<agent>`);
    else if (!agentNames.includes(name.slice('bossy:'.length))) errors.push(`Agent(${name}) names no agent in agents/`);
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
  const listedErrors = held.spawns.length > 0 && context.listed.has(`bossy:${name}`) ? [`${name} is listed in an Agent(...) list and must not hold Agent`] : [];
  return prefixErrors(prefix, [
    ...missingFieldErrors(values), ...nameErrors(values), ...valueErrors(values),
    ...spawnErrors(held, context.names), ...listedErrors
  ]);
}

function replyProblems(repository, file) {
  const name = repository.relative(file);
  const text = repository.text(file);
  const problems = [];
  if (OLD_TIER.test(text)) problems.push(`${name} names the tier Engineer; the tiers are Intern, Junior and Senior`);
  if (!name.startsWith('agents/')) return problems;
  if (!repository.lines(file).some((line) => CAP_WITH_FILE.test(line))) {
    problems.push(`${name} lacks the 2,000-token reply cap with the file rule: state that a longer result goes to the file the lead names`);
  }
  if (name === 'agents/orchestrator.md') {
    if (!ONE_LANGUAGE.test(text)) problems.push(`${name} lacks the one-language rule for messages to the user`);
    if (!TIERS.every((tier) => text.includes(tier))) problems.push(`${name} lacks the tier names Intern, Junior and Senior`);
  }
  return problems;
}

export function checkAgentFrontmatter(report, repository) {
  const agents = repository.markdownIn('agents').map((file) => ({
    file, name: basename(file, '.md'), ...readFrontmatter(repository.lines(file), { keys: AGENT_FIELDS })
  }));
  const context = { names: agents.map(({ name }) => name), listed: new Set(agents.flatMap(({ values }) => parseTools(values).listed)) };
  const errors = [
    ...agents.flatMap((agent) => agentErrors(repository, agent, context)),
    ...repository.pluginMarkdownFiles().flatMap((file) => replyProblems(repository, file))
  ];
  assertNoProblems(report, errors, agents.length, 'Agent frontmatter', 'every agent uses the documented frontmatter, states the 2,000-token reply cap and the file rule, and no file names the tier Engineer');
}
