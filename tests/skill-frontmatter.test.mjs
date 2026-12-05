import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSkillFrontmatter } from '../scripts/checks/skill-frontmatter.mjs';
import { checkOutcome } from './check-outcome.mjs';

const DESCRIPTION = 'description: Use when testing a check. Not for real skills.';

function frontmatterResult(name, extraLines, description = DESCRIPTION) {
  const folder = name ?? 'demo';
  const lines = ['---', `name: ${folder}`, description, ...extraLines, '---', 'Body.'];
  return checkOutcome(checkSkillFrontmatter, { [`skills/${folder}/SKILL.md`]: lines.join('\n') });
}

const ACCEPTED_KEYS = [
  'license: MIT',
  'compatibility: Needs node 20',
  'user-invocable: false',
  'disallowed-tools: Bash',
  'context: fork',
  'agent: Explore',
  'when_to_use: Use when testing',
  'arguments: issue branch',
  'background: false',
  'paths: "src/**/*.js"',
];

for (const line of ACCEPTED_KEYS) {
  test(`accepts ${line.split(':')[0]}`, () => {
    const outcome = frontmatterResult(null, [line]);
    assert.equal(outcome.ok, true, outcome.detail);
  });
}

test('accepts a description of 35 words and rejects 36', () => {
  const filler = (count) => Array.from({ length: count }, (_, index) => `w${index}`).join(' ');
  const run = (count) => frontmatterResult(null, [], `description: Use when testing. Not for real skills. ${filler(count - 7)}`);
  const accepted = run(35);
  assert.equal(accepted.ok, true, accepted.detail);
  const rejected = run(36);
  assert.equal(rejected.ok, false);
  assert.match(rejected.detail, /36 words, over 35/);
});

function assertRejected(outcome, pattern) {
  assert.equal(outcome.ok, false);
  assert.match(outcome.detail, pattern);
}

test('rejects a name holding claude', () => {
  assertRejected(frontmatterResult('claude-x', []), /reserved word/);
});

test('accepts a 500-char compatibility and rejects 501', () => {
  assert.equal(frontmatterResult(null, [`compatibility: ${'a'.repeat(500)}`]).ok, true);
  assertRejected(frontmatterResult(null, [`compatibility: ${'a'.repeat(501)}`]), /compatibility exceeds 500/);
});

test('rejects a non-boolean user-invocable', () => {
  assertRejected(frontmatterResult(null, ['user-invocable: maybe']), /user-invocable must be true or false/);
});

test('rejects hooks and points to CONTRIBUTING.md', () => {
  assertRejected(frontmatterResult(null, ['hooks: {}']), /CONTRIBUTING\.md/);
});

test('rejects a non-boolean background', () => {
  assertRejected(frontmatterResult(null, ['background: maybe']), /background must be true or false/);
});

test('rejects the list form of arguments, naming the field', () => {
  assertRejected(frontmatterResult(null, ['arguments: [issue, branch]']), /arguments uses an ambiguous plain YAML scalar/);
});

test('rejects a repeated key, naming it', () => {
  assertRejected(frontmatterResult(null, ['license: MIT', 'license: MIT']), /duplicate frontmatter key: license/);
});

test('rejects description plus when_to_use over 1536 characters', () => {
  assertRejected(frontmatterResult(null, [`when_to_use: ${'a'.repeat(1500)}`]), /exceed 1536 characters/);
  assert.equal(frontmatterResult(null, [`when_to_use: ${'a'.repeat(1000)}`]).ok, true);
});
