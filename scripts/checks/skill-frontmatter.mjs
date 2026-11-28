import path from 'node:path';
import { missingFieldErrors, modelAndEffortErrors } from '#shared-values';
import { assertNoProblems, prefixErrors } from '../lib/report.mjs';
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

function skillErrors(file, values) {
  const errors = [...missingFieldErrors(values), ...modelAndEffortErrors(values)];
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
  return errors;
}

function frontmatterErrors(repository, files) {
  return files.flatMap((file) => {
    const parsed = readFrontmatter(repository.lines(file), SKILL_SPEC);
    const messages = parsed.errors.length > 0 ? parsed.errors : skillErrors(file, parsed.values);
    return prefixErrors(repository.relative(file), messages);
  });
}

export function checkSkillFrontmatter(report, repository) {
  const files = repository.everySkillFile();
  assertNoProblems(report, frontmatterErrors(repository, files), files.length, 'YAML frontmatter', 'every skill uses the strict portable subset');
}
