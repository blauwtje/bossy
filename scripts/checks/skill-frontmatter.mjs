import path from 'node:path';
import { ALLOWED_EFFORT, MODEL_RULE, isAllowedModel } from '#shared-values';
import { readFrontmatter } from '../lib/frontmatter.mjs';

const SKILL_NAME_SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED_NAME = /anthropic|claude/;
const COMPATIBILITY_LIMIT = 500;
const LISTING_LIMIT = 1536;
const DESCRIPTION_WORD_LIMIT = 35;
const SKILL_SPEC = {
  keys: [
    'name', 'description', 'effort', 'model', 'allowed-tools', 'argument-hint', 'disable-model-invocation', 'shell',
    'license', 'compatibility', 'user-invocable', 'disallowed-tools', 'context', 'agent', 'when_to_use', 'arguments',
    'background', 'paths'
  ],
  booleans: ['disable-model-invocation', 'user-invocable', 'background'],
  strictPlain: true,
  forbidden: { hooks: 'hooks is not allowed in a skill: CONTRIBUTING.md ## Hooks says when a hook may be added' }
};

function skillErrors(file, relative, values) {
  const errors = [];
  if (!values.has('name') || !values.has('description')) errors.push(`${relative}: frontmatter must contain name and description`);
  if (values.has('effort') && !ALLOWED_EFFORT.includes(values.get('effort'))) {
    errors.push(`${relative}: effort must be one of ${ALLOWED_EFFORT.join(', ')}`);
  }
  if (values.has('model') && !isAllowedModel(values.get('model'))) errors.push(`${relative}: model must be ${MODEL_RULE}`);
  const name = values.get('name') ?? '';
  const description = values.get('description') ?? '';
  if (!SKILL_NAME_SHAPE.test(name) || name.length > 64) errors.push(`${relative}: invalid skill name '${name}'`);
  if (RESERVED_NAME.test(name)) errors.push(`${relative}: skill name '${name}' holds a reserved word`);
  if ((values.get('compatibility') ?? '').length > COMPATIBILITY_LIMIT) {
    errors.push(`${relative}: compatibility exceeds ${COMPATIBILITY_LIMIT} characters`);
  }
  if (name !== path.basename(path.dirname(file))) errors.push(`${relative}: name does not match directory`);
  if (description.trim() === '' || description.length > 1024 || /[<>]/.test(description)) {
    errors.push(`${relative}: invalid description`);
  }
  if (description.length + (values.get('when_to_use') ?? '').length > LISTING_LIMIT) {
    errors.push(`${relative}: description and when_to_use exceed ${LISTING_LIMIT} characters`);
  }
  const descriptionWords = description.trim().split(/\s+/).filter(Boolean).length;
  if (descriptionWords > DESCRIPTION_WORD_LIMIT) {
    errors.push(`${relative}: description holds ${descriptionWords} words, over ${DESCRIPTION_WORD_LIMIT}`);
  }
  return errors;
}

function frontmatterErrors(repository) {
  return repository.everySkillFile().flatMap((file) => {
    const relative = repository.relative(file);
    const parsed = readFrontmatter(repository.lines(file), SKILL_SPEC);
    if (parsed.errors.length > 0) return parsed.errors.map((message) => `${relative}: ${message}`);
    return skillErrors(file, relative, parsed.values);
  });
}

export function checkSkillFrontmatter(report, repository) {
  const errors = frontmatterErrors(repository);
  report.assert(
    errors.length === 0,
    'YAML frontmatter',
    { pass: 'every skill uses the strict portable subset', fail: errors.join('; ') }
  );
}
