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

for (const rule of ['Bash(bossy *)', 'Bash(bossy:*)', 'Read Bash(bossy *)', 'Bash', 'Read, Bash', 'Bash(*)', 'Bash(*bossy *)', 'Bash(bossy r*)']) {
  test(`rejects allowed-tools ${rule}, which also allows any shell command through run-proof`, () => {
    assertRejected(frontmatterResult(null, [`allowed-tools: ${rule}`]), /runs any shell command.*Bash\(bossy rules \*\)/);
  });
}

test('accepts allowed-tools that name each bossy command', () => {
  const outcome = frontmatterResult(null, ['allowed-tools: Read Bash(git status *) Bash(bossy run-proof *) Bash(bossy rules *)']);
  assert.equal(outcome.ok, true, outcome.detail);
});

for (const line of ['model: sonnet', 'effort: medium']) {
  test(`rejects ${line.split(':')[0]} in a skill and names the agent as the place`, () => {
    const outcome = frontmatterResult(null, [line]);
    assert.equal(outcome.ok, false);
    assert.match(outcome.detail, /is not allowed in a skill: .*set it on an agent/);
  });
}

for (const line of ['model: sonnet', 'effort: medium']) {
  test(`accepts ${line.split(':')[0]} on a skill with context fork`, () => {
    const outcome = frontmatterResult(null, ['context: fork', line]);
    assert.equal(outcome.ok, true, outcome.detail);
  });

  test(`rejects ${line.split(':')[0]} without context fork and names context fork as the way out`, () => {
    assertRejected(frontmatterResult(null, [line]), /add context: fork/);
  });
}

test('says a skill model switches the session only when the user types /name', () => {
  assertRejected(frontmatterResult(null, ['model: sonnet']), /when the user types \/name/);
});

test('rejects an unknown model on a forked skill', () => {
  assertRejected(frontmatterResult(null, ['context: fork', 'model: gpt']), /model must be/);
});
