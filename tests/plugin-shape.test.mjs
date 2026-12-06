import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { checkPluginShape } from '../scripts/checks/plugin-shape.mjs';
import { createRepository } from '../scripts/lib/repository.mjs';
import { checkOutcome } from './check-outcome.mjs';
import { tempDir, writeFiles } from './harness.mjs';

const skill = (body) => `---\nname: a\ndescription: "Does a. Use when a."\n---\n\n${body}\n`;
const GOOD_SKILL = skill('# A\n\n**One rule.** Why it holds.\n\n| You think | Do instead |\n|---|---|\n| x | y |\n\nMore in [references/more.md](references/more.md).\n\n```text\nexample\n```');
const GOOD_AGENT = '---\nname: helper\n---\n\n# Helper\n\nYou are a helper.\n\n```text\nDONE\n```\n';
const GOOD = {
  'README.md': '# R\n\n[a](skills/a/SKILL.md) and [helper](agents/helper.md)\n',
  'skills/a/SKILL.md': GOOD_SKILL,
  'skills/a/references/more.md': '# More',
  'agents/helper.md': GOOD_AGENT
};

const run = (changes) => checkOutcome(checkPluginShape, { ...GOOD, ...changes });

test('a skill and agent in the standard shape pass', () => {
  const result = run({});
  assert.equal(result.ok, true, result.detail);
});

test('a skill without a # title fails', () => {
  const result = run({ 'skills/a/SKILL.md': skill('**One rule.**\n\n| a |\n\n[m](references/more.md)') });
  assert.match(result.detail, /skills\/a\/SKILL\.md does not open with a # title/);
});

test('a skill whose first paragraph is not a bold rule fails', () => {
  const result = run({ 'skills/a/SKILL.md': skill('# A\n\nOne rule.\n\n| a |\n\n[m](references/more.md)') });
  assert.match(result.detail, /skills\/a\/SKILL\.md does not open its first paragraph with a bold rule/);
});

test('a skill with a table but no code block fails', () => {
  const result = run({ 'skills/a/SKILL.md': skill('# A\n\n**One rule.**\n\n| a | b |\n\n[m](references/more.md)') });
  assert.match(result.detail, /skills\/a\/SKILL\.md holds no example/);
});

test('a reference file the skill does not link fails', () => {
  const result = run({ 'skills/a/references/other.md': '# Other' });
  assert.match(result.detail, /skills\/a\/references\/other\.md is not linked from skills\/a\/SKILL\.md/);
});

test('an agent with no title or report example fails', () => {
  const result = run({ 'agents/helper.md': '---\nname: helper\n---\n\nYou are a helper.\n' });
  assert.match(result.detail, /agents\/helper\.md does not open with a # title/);
  assert.match(result.detail, /agents\/helper\.md holds no report example/);
});

test('a skill the README does not link fails', () => {
  const result = run({ 'README.md': '# R\n\n[helper](agents/helper.md)\n' });
  assert.match(result.detail, /README\.md does not link skills\/a\/SKILL\.md/);
});

test('a path only in a code span does not count as a link', () => {
  const result = run({ 'README.md': '# R\n\n`skills/a/SKILL.md` and [helper](agents/helper.md)\n' });
  assert.match(result.detail, /README\.md does not link skills\/a\/SKILL\.md/);
});

test('a script outside scripts/ and tests/ fails', () => {
  const result = run({ 'src/bad.mjs': 'export const a = 1;\n' });
  assert.match(result.detail, /src\/bad\.mjs is a script outside scripts\/ and tests\//);
});

test('a hidden test of an eval case passes, a script elsewhere in evals/ fails', () => {
  const result = run({ 'evals/late/hidden/fees.test.mjs': 'export const a = 1;\n', 'evals/late/helper.mjs': 'export const a = 1;\n' });
  assert.doesNotMatch(result.detail, /fees\.test\.mjs/);
  assert.match(result.detail, /evals\/late\/helper\.mjs is a script outside scripts\/ and tests\//);
});

test('a skill folder without SKILL.md fails', () => {
  const result = run({ 'skills/b/references/more.md': '# More' });
  assert.match(result.detail, /skills\/b\/SKILL\.md is missing/);
});

const withPath = (path) => skill(`# A\n\n**One rule.** Why.\n\n[m](references/more.md)\n\n\`\`\`text\nexample\n\`\`\`\n\n!\`cat "\${CLAUDE_SKILL_DIR}/${path}"\``);

test('a CLAUDE_SKILL_DIR path that exists passes', () => {
  const result = run({ 'skills/a/SKILL.md': withPath('references/more.md'), });
  assert.equal(result.ok, true, result.detail);
  const outside = run({ 'skills/a/SKILL.md': withPath('../../rules/BASE.md'), 'rules/BASE.md': '# Base' });
  assert.equal(outside.ok, true, outside.detail);
});

test('a CLAUDE_SKILL_DIR path that does not exist fails and names it', () => {
  const result = run({ 'skills/a/SKILL.md': withPath('../rules/BASE.md'), 'rules/BASE.md': '# Base' });
  assert.equal(result.ok, false);
  assert.match(result.detail, /skills\/a\/SKILL\.md names \$\{CLAUDE_SKILL_DIR\}\/\.\.\/rules\/BASE\.md, which does not exist/);
});

test('a CLAUDE_SKILL_DIR path in a reference file is checked against the skill folder', () => {
  const result = run({ 'skills/a/references/more.md': '# More\n\nRead ${CLAUDE_SKILL_DIR}/missing.md' });
  assert.match(result.detail, /skills\/a\/references\/more\.md names \$\{CLAUDE_SKILL_DIR\}\/missing\.md, which does not exist/);
});

const sized = (count) => GOOD_SKILL + 'x\n'.repeat(count - GOOD_SKILL.trimEnd().split('\n').length);

test('a SKILL.md of 500 lines passes', () => {
  const result = run({ 'skills/a/SKILL.md': sized(500) });
  assert.equal(result.ok, true, result.detail);
});

test('a SKILL.md of 501 lines fails and names its count', () => {
  const result = run({ 'skills/a/SKILL.md': sized(501) });
  assert.equal(result.ok, false);
  assert.match(result.detail, /skills\/a\/SKILL\.md holds 501 lines/);
});

test('a reference file beside SKILL.md is allowed and not counted', () => {
  const result = run({ 'skills/a/SKILL.md': sized(400), 'skills/a/references/more.md': 'x\n'.repeat(400) });
  assert.equal(result.ok, true, result.detail);
});

test('a skill naming x.mjs fails, in a reference file too', () => {
  const result = run({ 'skills/a/references/more.md': 'run x.mjs now' });
  assert.match(result.detail, /skills\/a\/references\/more\.md names the script x\.mjs/);
});

test('a skill may name orchestrate-prompt.mjs', () => {
  const result = run({ 'skills/a/references/more.md': 'run node orchestrate-prompt.mjs now' });
  assert.equal(result.ok, true, result.detail);
});

test('a non-markdown file in a skill folder fails', () => {
  const result = run({ 'skills/a/run.txt': 'text' });
  assert.match(result.detail, /skills\/a\/run\.txt is not a \.md file/);
});

function gitRepositoryWith(files) {
  const root = writeFiles(tempDir('bossy-plugin-shape-git-'), { '.gitignore': '.DS_Store\n', ...GOOD, ...files });
  execFileSync('git', ['init'], { cwd: root, stdio: 'ignore' });
  return createRepository(root);
}

function shapeCheckOf(repository) {
  let outcome;
  const assert = (ok, name, details) => { outcome = { status: ok ? 'PASS' : 'FAIL', detail: ok ? details.pass : details.fail }; };
  checkPluginShape({ assert }, repository);
  return outcome;
}

test('a git-ignored file in a skill folder is not listed, an untracked one is', () => {
  const ignored = shapeCheckOf(gitRepositoryWith({ 'skills/a/.DS_Store': 'x', 'skills/.DS_Store': 'x' }));
  assert.equal(ignored.status, 'PASS', ignored.detail);
  const stray = shapeCheckOf(gitRepositoryWith({ 'skills/a/.DS_Store': 'x', 'skills/a/notes.txt': 'x' }));
  assert.equal(stray.status, 'FAIL');
  assert.match(stray.detail, /skills\/a\/notes\.txt is not a \.md file/);
  assert.doesNotMatch(stray.detail, /DS_Store/);
});

test('outside a git repository a file under a dot-folder is not listed', () => {
  const root = tempDir();
  writeFiles(root, { 'skills/a/SKILL.md': 'text', 'skills/.cache/x.md': 'x' });
  const repository = createRepository(root);
  const listed = repository.walk(`${root}/skills`, () => true);
  assert.deepEqual(listed.map(repository.relative), ['skills/a/SKILL.md']);
});
