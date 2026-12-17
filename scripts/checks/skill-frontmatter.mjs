import path from 'node:path';
import { missingFieldErrors, modelAndEffortErrors } from '#shared-values';
import { assertNoProblems, prefixErrors } from '../lib/report.mjs';
import { readFrontmatter } from '../lib/frontmatter.mjs';

const SKILL_NAME_SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED_NAME = /anthropic|claude/;
const COMPATIBILITY_LIMIT = 500;
const LISTING_LIMIT = 1536;
const DESCRIPTION_WORD_LIMIT = 35;
const RUN_PROOF = 'bossy run-proof ';
const OPEN_BASH_RULE = /\bBash\b(?!\()|\bBash\(([^)*]*)\*/g;
const SKILL_SPEC = {
  keys: [
    'name', 'description', 'effort', 'model', 'allowed-tools', 'argument-hint', 'disable-model-invocation', 'shell',
    'license', 'compatibility', 'user-invocable', 'disallowed-tools', 'context', 'agent', 'when_to_use', 'arguments',
    'background', 'paths'
  ],
  booleans: ['disable-model-invocation', 'user-invocable', 'background'],
  strictPlain: true,
  forbidden: {
    hooks: 'hooks is not allowed in a skill: put plugin lifecycle hooks in hooks/hooks.json (CONTRIBUTING.md ## The standard)'
  }
};
const INLINE_ONLY_REASONS = {
  model: 'it switches the session model when the user types /name and rereads the history uncached',
  effort: 'it changes the session effort for the rest of the turn'
};

function inlineModelErrors(values) {
  if (values.get('context') === 'fork') return modelAndEffortErrors(values);
  return Object.entries(INLINE_ONLY_REASONS)
    .filter(([key]) => values.has(key))
    .map(([key, reason]) => `${key} is not allowed in a skill: ${reason}; set it on an agent, or add context: fork to run the skill as a subagent (CONTRIBUTING.md ## The standard)`);
}

function allowsAnyShellCommand(allowedTools) {
  return [...allowedTools.matchAll(OPEN_BASH_RULE)]
    .map(([, start = '']) => start.replace(/:$/, ' '))
    .some((start) => start !== RUN_PROOF && RUN_PROOF.startsWith(start));
}

function skillErrors(file, values) {
  const errors = [...missingFieldErrors(values), ...inlineModelErrors(values)];
  const name = values.get('name') ?? '';
  const description = values.get('description') ?? '';
  if (!SKILL_NAME_SHAPE.test(name) || name.length > 64) errors.push(`invalid skill name '${name}'`);
  if (RESERVED_NAME.test(name)) errors.push(`skill name '${name}' holds a reserved word`);
  if ((values.get('compatibility') ?? '').length > COMPATIBILITY_LIMIT) {
    errors.push(`compatibility exceeds ${COMPATIBILITY_LIMIT} characters`);
  }
  if (name !== path.basename(path.dirname(file))) errors.push('name does not match directory');
  if (description.trim() === '' || description.length > 1024 || /[<>]/.test(description)) {
    errors.push('invalid description');
  }
  if (description.length + (values.get('when_to_use') ?? '').length > LISTING_LIMIT) {
    errors.push(`description and when_to_use exceed ${LISTING_LIMIT} characters`);
  }
  const descriptionWords = description.trim().split(/\s+/).filter(Boolean).length;
  if (descriptionWords > DESCRIPTION_WORD_LIMIT) {
    errors.push(`description holds ${descriptionWords} words, over ${DESCRIPTION_WORD_LIMIT}`);
  }
  if (allowsAnyShellCommand(values.get('allowed-tools') ?? '')) {
    errors.push('allowed-tools holds a Bash rule that also allows `bossy run-proof -- <command>`, which runs any shell command: name each command, such as Bash(bossy rules *)');
  }
  return errors;
}

export function checkSkillFrontmatter(report, repository) {
  const files = repository.everySkillFile();
  const errors = files.flatMap((file) => {
    const parsed = readFrontmatter(repository.lines(file), SKILL_SPEC);
    return prefixErrors(repository.relative(file), parsed.errors.length > 0 ? parsed.errors : skillErrors(file, parsed.values));
  });
  assertNoProblems(report, errors, files.length, 'YAML frontmatter', 'every skill uses the strict portable subset');
}
