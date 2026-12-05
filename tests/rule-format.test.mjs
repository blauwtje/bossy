import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRuleFormat } from '../scripts/checks/rule-format.mjs';
import { checkOutcome } from './check-outcome.mjs';

const words = (count) => Array.from({ length: count }, (_, index) => `w${index}`).join(' ');
const bullets = (count, size) => Array.from({ length: count }, () => `- ${words(size)}.`).join('\n') + '\n';
const lines = (sizes) => sizes.map((size) => `- ${words(size)}.`).join('\n') + '\n';
const run = (files) => checkOutcome(checkRuleFormat, files);

test('a sentence of 25 words passes', () => {
  const result = run({ 'rules/BASE.md': `${words(25)}.\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a sentence of 26 words fails with path, line and count', () => {
  const result = run({ 'rules/BASE.md': `# Base\n\n- ${words(26)}.\n` });
  assert.match(result.detail, /rules\/BASE\.md:3 26 words/);
});

test('two short sentences on one line pass', () => {
  const result = run({ 'rules/BASE.md': `${words(20)}. ${words(20)}.\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a numbered marker is not counted', () => {
  const result = run({ 'rules/CODE.md': `1. ${words(25)}.\n- a.\n- b.\n- c.\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a fenced code block and a table line are skipped', () => {
  const result = run({ 'rules/BASE.md': `\`\`\`\n${words(40)}\n\`\`\`\n| ${words(40)} |\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a file outside the rule files is not checked', () => {
  const result = run({ 'rules/BASE.md': 'short.\n', 'CONTRIBUTING.md': `${words(40)}.\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a rule file with a bullet median of 13 fails with file, figure and limit', () => {
  const result = run({ 'rules/CODE.md': bullets(3, 13) });
  assert.match(result.detail, /rules\/CODE\.md bullet median 13 > 12/);
});

test('a rule file with a bullet median of 12 passes', () => {
  const result = run({ 'rules/CODE.md': bullets(3, 12) });
  assert.equal(result.ok, true, result.detail);
});

test('the median of an even count is the mean of the two middle bullets', () => {
  const result = run({ 'rules/CODE.md': `- ${words(10)}.\n- ${words(15)}.\n` });
  assert.match(result.detail, /bullet median 12\.5 > 12/);
});

test('a rule file over 485 words fails', () => {
  const result = run({ 'rules/BASE.md': bullets(41, 12) });
  assert.match(result.detail, /rules\/BASE\.md words 533 > 485/);
});

test('a rule file of exactly 485 words passes', () => {
  const result = run({ 'rules/BASE.md': `${Array.from({ length: 97 }, () => `${words(5)}.`).join('\n')}\n` });
  assert.equal(result.ok, true, result.detail);
});

test('the median sorts numerically over unsorted one- and two-digit bullets', () => {
  assert.equal(run({ 'rules/CODE.md': lines([15, 2, 10]) }).ok, true);
  const result = run({ 'rules/CODE.md': lines([20, 2, 14, 12]) });
  assert.match(result.detail, /bullet median 13 > 12/);
});

test('a SKILL.md in rules fails', () => {
  const result = run({ 'rules/BASE.md': 'short.\n', 'rules/SKILL.md': '---\nname: rules\n---\n' });
  assert.match(result.detail, /rules\/SKILL\.md/);
});

test('a missing rules folder inspects nothing and fails', () => {
  const result = run({ 'README.md': 'x\n' });
  assert.equal(result.ok, false);
  assert.match(result.detail, /inspected nothing/);
});
