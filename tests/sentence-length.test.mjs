import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSentenceLength } from '../scripts/checks/sentence-length.mjs';
import { checkOutcome } from './check-outcome.mjs';

const words = (count) => Array.from({ length: count }, (_, index) => `w${index}`).join(' ');
const run = (files) => checkOutcome(checkSentenceLength, files);

test('a sentence of 25 words passes', () => {
  const result = run({ 'BASE.md': `- ${words(25)}.\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a sentence of 26 words fails with path, line and count', () => {
  const result = run({ 'BASE.md': `# Base\n\n- ${words(26)}.\n` });
  assert.match(result.detail, /BASE\.md:3 26 words/);
});

test('two short sentences on one line pass', () => {
  const result = run({ 'CODE.md': `${words(20)}. ${words(20)}.\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a numbered marker is not counted', () => {
  const result = run({ 'CODE.md': `1. ${words(25)}.\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a fenced code block and a table line are skipped', () => {
  const result = run({ 'CODE.md': `\`\`\`\n${words(40)}\n\`\`\`\n| ${words(40)} |\n` });
  assert.equal(result.ok, true, result.detail);
});

test('a dotted rule file is checked', () => {
  const result = run({ '.claude/CLAUDE.md': `- ${words(30)}.\n` });
  assert.match(result.detail, /\.claude\/CLAUDE\.md:1 30 words/);
});

test('a file outside the rule files is not checked', () => {
  const result = run({ 'BASE.md': 'short.\n', 'skills/a/SKILL.md': `${words(40)}.\n` });
  assert.equal(result.ok, true, result.detail);
});
