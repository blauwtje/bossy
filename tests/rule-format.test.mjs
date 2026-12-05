import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRuleFormat } from '../scripts/checks/rule-format.mjs';
import { checkOutcome } from './check-outcome.mjs';

const words = (count) => Array.from({ length: count }, (_, index) => `w${index}`).join(' ');
const run = (files) => checkOutcome(checkRuleFormat, files);

test('a sentence of 25 words passes', () => {
  const result = run({ 'CONTRIBUTING.md': `- ${words(25)}.\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a sentence of 26 words fails with path, line and count', () => {
  const result = run({ 'CONTRIBUTING.md': `# Base\n\n- ${words(26)}.\n` });
  assert.match(result.detail, /CONTRIBUTING\.md:3 26 words/);
});

test('two short sentences on one line pass', () => {
  const result = run({ 'CONTRIBUTING.md': `${words(20)}. ${words(20)}.\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a numbered marker is not counted', () => {
  const result = run({ 'CONTRIBUTING.md': `1. ${words(25)}.\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a fenced code block and a table line are skipped', () => {
  const result = run({ 'CONTRIBUTING.md': `\`\`\`\n${words(40)}\n\`\`\`\n| ${words(40)} |\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a dotted rule file is checked', () => {
  const result = run({ '.claude/CLAUDE.md': `- ${words(30)}.\n` });
  assert.match(result.detail, /\.claude\/CLAUDE\.md:1 30 words/);
});

test('a file outside the rule files is not checked', () => {
  const result = run({ 'CONTRIBUTING.md': 'short.\n', 'skills/a/SKILL.md': `${words(40)}.\n` });
  assert.equal(result.ok, true, result.detail);
});

const bullets = (count, size) => Array.from({ length: count }, () => `- ${words(size)}.`).join('\n') + '\n';

test('a listed file with a bullet median of 13 fails with file, figure and limit', () => {
  const result = run({ '.claude/landing.md': bullets(3, 13) });
  assert.match(result.detail, /\.claude\/landing\.md bullet median 13 > 12/);
});

test('a listed file with a bullet median of 12 passes', () => {
  const result = run({ '.claude/landing.md': bullets(3, 12) });
  assert.equal(result.ok, true, result.detail);
});

test('the median of an even count is the mean of the two middle bullets', () => {
  const result = run({ '.claude/landing.md': `- ${words(10)}.\n- ${words(15)}.\n` });
  assert.match(result.detail, /bullet median 12\.5 > 12/);
});

test('a listed file over its word cap fails', () => {
  const result = run({ '.claude/landing.md': bullets(41, 12) });
  assert.match(result.detail, /\.claude\/landing\.md words 533 > 485/);
});

test('an unlisted file may have long bullets', () => {
  const result = run({ 'CONTRIBUTING.md': bullets(3, 20) });
  assert.equal(result.ok, true, result.detail);
});

const lines = (sizes) => sizes.map((size) => `- ${words(size)}.`).join('\n') + '\n';

test('core.md over 190 words fails', () => {
  const result = run({ 'rules/core.md': bullets(13, 14) });
  assert.match(result.detail, /rules\/core\.md words 195 > 190/);
});

test('core.md with a 26-word sentence fails', () => {
  const result = run({ 'rules/core.md': `- ${words(26)}.\n` });
  assert.match(result.detail, /rules\/core\.md:1 26 words/);
});

test('the median sorts numerically over unsorted one- and two-digit bullets', () => {
  assert.equal(run({ '.claude/landing.md': lines([15, 2, 10]) }).ok, true);
  const result = run({ '.claude/landing.md': lines([20, 2, 14, 12]) });
  assert.match(result.detail, /bullet median 13 > 12/);
});
