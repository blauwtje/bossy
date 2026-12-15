import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { checkTextGrowth } from '../scripts/checks/text-growth.mjs';
import { createRepository } from '../scripts/lib/repository.mjs';
import { gitText } from '#git';
import { tempDir, writeFiles } from './harness.mjs';

const changelog = (...entries) => `# Changelog\n\n## Unreleased\n\n### Changed\n${entries.join('\n')}\n\n## 1.0.0 - 2026-01-01\n`;
const BASE_FILES = {
  'agents/builder.md': 'one\ntwo\nthree\n',
  'skills/build/SKILL.md': 'four\nfive\n',
  'evals/build-red-first/case.yaml': 'name: build-red-first\n',
  'evals-cost/build-dependent-tests/case.yaml': 'name: build-dependent-tests\n',
  'evals-cost/data/notes.txt': 'not a case\n',
  'CHANGELOG.md': changelog('- old line about `build-red-first`')
};
const GROWN = { 'agents/builder.md': 'one\ntwo\nthree\nmore\nagain\n' };

function commitAll(root) {
  gitText(root, ['add', '-A']);
  gitText(root, ['-c', 'user.name=Jane Doe', '-c', 'user.email=user@example.com', 'commit', '-q', '-m', 'commit']);
}

const markOriginMain = (root) => gitText(root, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);

function commitAsMain(root) {
  commitAll(root);
  markOriginMain(root);
}

function repositoryAtMain({ originMain = true } = {}) {
  const root = tempDir('text-growth-');
  gitText(root, ['init', '-q', '-b', 'main']);
  writeFiles(root, BASE_FILES);
  commitAll(root);
  if (originMain) markOriginMain(root);
  return root;
}

function outcomes(root) {
  const results = [];
  checkTextGrowth({ result: (status, name, detail) => results.push({ status, name, detail }) }, createRepository(root));
  assert.deepEqual(results.map(({ name }) => name), ['text growth', 'always-loaded text', 'line length']);
  return results;
}

const outcome = (root) => outcomes(root)[0];
const outcomeAfter = (files) => outcome(writeFiles(repositoryAtMain(), files));

const entry = (name, description, extra = '') => `---\nname: ${name}\ndescription: ${description}\n${extra}---\nbody\n`;
const LOADED_FILES = {
  'agents/builder.md': entry('builder', 'd'.repeat(33)),
  'skills/build/SKILL.md': entry('build', 'd'.repeat(35))
};

function loadedRepository() {
  const root = writeFiles(repositoryAtMain(), LOADED_FILES);
  commitAsMain(root);
  return root;
}

const loadedAfter = (files) => outcomes(writeFiles(loadedRepository(), files))[1];
const LONGER = { 'agents/builder.md': entry('builder', 'd'.repeat(73)) };

test('growth without proof fails and names each grown file with its net lines', () => {
  const { status, detail } = outcomeAfter({ ...GROWN, 'skills/build/SKILL.md': 'four\nfive\nsix\n' });
  assert.equal(status, 'FAIL');
  assert.match(detail, /agents\/builder\.md \+2, skills\/build\/SKILL\.md \+1/);
  assert.match(detail, /add or update an eval case\.yaml, or name an existing case in a new ## Unreleased line with its result/);
});

test('joined lines with more words fail as net words', () => {
  const { status, detail } = outcomeAfter({ 'agents/builder.md': 'one two three four five\n' });
  assert.equal(status, 'FAIL');
  assert.match(detail, /agents\/builder\.md \+2/);
});

test('added blank lines are no net growth', () => {
  const { status, detail } = outcomeAfter({ 'agents/builder.md': 'one\ntwo\nthree\n\n\n\n' });
  assert.equal(status, 'PASS');
  assert.match(detail, /no net growth/);
});

test('growth plus a changed case.yaml passes and names it', () => {
  const { status, detail } = outcomeAfter({ ...GROWN, 'evals/build-red-first/case.yaml': 'name: build-red-first\nwhy: x\n' });
  assert.equal(status, 'PASS');
  assert.match(detail, /evals\/build-red-first\/case\.yaml/);
});

test('growth plus an untracked new case.yaml passes', () => {
  const { status, detail } = outcomeAfter({ ...GROWN, 'evals-cost/new-case/case.yaml': 'name: new-case\n' });
  assert.equal(status, 'PASS');
  assert.match(detail, /evals-cost\/new-case\/case\.yaml/);
});

test('a deleted case.yaml is no proof', () => {
  const root = writeFiles(repositoryAtMain(), GROWN);
  rmSync(path.join(root, 'evals/build-red-first/case.yaml'));
  assert.equal(outcome(root).status, 'FAIL');
});

test('growth plus a new Unreleased line naming an existing case passes', () => {
  const { status, detail } = outcomeAfter({ ...GROWN, 'CHANGELOG.md': changelog('- old line about `build-red-first`', '- grew, `build-dependent-tests` 3/3') });
  assert.equal(status, 'PASS');
  assert.match(detail, /## Unreleased line naming `build-dependent-tests`/);
});

test('an Unreleased line that already existed at origin/main does not count', () => {
  const { status } = outcomeAfter({ ...GROWN, 'CHANGELOG.md': changelog('- old line about `build-red-first`', '- a line naming no case') });
  assert.equal(status, 'FAIL');
});

test('a line naming a directory that is not a case does not count', () => {
  const { status } = outcomeAfter({ ...GROWN, 'CHANGELOG.md': changelog('- grew, `data` and `no-such-case`') });
  assert.equal(status, 'FAIL');
});

test('text moved between two counted files passes', () => {
  const { status } = outcomeAfter({ 'agents/builder.md': 'one\n', 'skills/build/SKILL.md': 'four\nfive\ntwo\nthree\n' });
  assert.equal(status, 'PASS');
});

test('a shrink passes', () => {
  const { status, detail } = outcomeAfter({ 'agents/builder.md': 'one\n' });
  assert.equal(status, 'PASS');
  assert.match(detail, /no net growth/);
});

test('an untracked new skill file counts all its lines', () => {
  const { status, detail } = outcomeAfter({ 'skills/build/references/new.md': 'a\nb\nc\n' });
  assert.equal(status, 'FAIL');
  assert.match(detail, /skills\/build\/references\/new\.md \+3/);
});

test('committed growth on a branch still counts against the merge base', () => {
  const root = writeFiles(repositoryAtMain(), GROWN);
  gitText(root, ['checkout', '-q', '-b', 'topic']);
  commitAll(root);
  assert.equal(outcome(root).status, 'FAIL');
});

test('no origin/main gives UNRUN', () => {
  for (const { status, detail } of outcomes(repositoryAtMain({ originMain: false }))) {
    assert.equal(status, 'UNRUN');
    assert.match(detail, /origin\/main/);
  }
});

test('longer always-loaded text without a stated reason fails with both totals', () => {
  const { status, detail } = loadedAfter(LONGER);
  assert.equal(status, 'FAIL');
  assert.match(detail, /20 before, 30 after/);
  assert.match(detail, /shorten it.*## Unreleased line with "always-loaded: <reason>"/);
});

test('a new Unreleased line with always-loaded: states the reason', () => {
  const { status, detail } = loadedAfter({ ...LONGER, 'CHANGELOG.md': changelog('- old line about `build-red-first`', '- always-loaded: longer builder description for routing') });
  assert.equal(status, 'PASS');
  assert.match(detail, /20 before, 30 after/);
});

test('an always-loaded line that already existed at origin/main states no reason', () => {
  const root = writeFiles(repositoryAtMain(), { ...LOADED_FILES, 'CHANGELOG.md': changelog('- always-loaded: old reason') });
  commitAsMain(root);
  assert.equal(outcomes(writeFiles(root, LONGER))[1].status, 'FAIL');
});

test('bodies, reference files and skills the model cannot invoke are not always loaded', () => {
  const { status, detail } = loadedAfter({
    'agents/builder.md': LOADED_FILES['agents/builder.md'] + 'more body\n',
    'skills/build/references/new.md': entry('new', 'not loaded'),
    'skills/manual/SKILL.md': entry('manual', 'only typed by the user', 'disable-model-invocation: true\n')
  });
  assert.equal(status, 'PASS');
  assert.match(detail, /20 before, 20 after/);
});

test('a new untracked skill counts', () => {
  const { status, detail } = loadedAfter({ 'skills/other/SKILL.md': entry('other', 'd'.repeat(35)) });
  assert.equal(status, 'FAIL');
  assert.match(detail, /20 before, 30 after/);
});

test('a deleted agent no longer counts', () => {
  const root = loadedRepository();
  rmSync(path.join(root, 'agents/builder.md'));
  const { status, detail } = outcomes(root)[1];
  assert.equal(status, 'PASS');
  assert.match(detail, /20 before, 10 after/);
});

test('an Unreleased line that only names the check states no reason', () => {
  const { status } = loadedAfter({ ...LONGER, 'CHANGELOG.md': changelog('- old line about `build-red-first`', '- the `always-loaded text` check is new') });
  assert.equal(status, 'FAIL');
});

const words = (count) => Array.from({ length: count }, (_, index) => `word${index}`).join(' ');
const lineLength = (root) => outcomes(root)[2];

test('a new line of 40 words fails and names file and line', () => {
  const { status, detail } = lineLength(writeFiles(repositoryAtMain(), { 'skills/build/SKILL.md': `four\nfive\n${words(40)}\n` }));
  assert.equal(status, 'FAIL');
  assert.match(detail, /skills\/build\/SKILL\.md:3 \(40 words\)/);
  assert.match(detail, /shorten/);
});

test('a new bullet line of 39 words passes', () => {
  assert.equal(lineLength(writeFiles(repositoryAtMain(), { 'agents/builder.md': `one\n- ${words(39)}\n` })).status, 'PASS');
});

test('a long line already in the merge base passes, also after a move to another file', () => {
  const root = writeFiles(repositoryAtMain(), { 'agents/builder.md': `${words(45)}\n` });
  commitAsMain(root);
  assert.equal(lineLength(root).status, 'PASS');
  rmSync(path.join(root, 'agents/builder.md'));
  assert.equal(lineLength(writeFiles(root, { 'skills/build/references/moved.md': `${words(45)}\n` })).status, 'PASS');
});

test('a long line in a new .claude markdown file fails', () => {
  const { status, detail } = lineLength(writeFiles(repositoryAtMain(), { '.claude/landing.md': `${words(40)}\n` }));
  assert.equal(status, 'FAIL');
  assert.match(detail, /\.claude\/landing\.md:1 /);
});

test('a long markdown table row passes, also with leading spaces', () => {
  const root = writeFiles(repositoryAtMain(), { '.claude/landing.md': `| ${words(40)} |\n  | ${words(40)} |\n` });
  assert.equal(lineLength(root).status, 'PASS');
});

test('a long line of the merge base that was only re-indented passes', () => {
  const root = writeFiles(repositoryAtMain(), { 'agents/builder.md': `- ${words(45)}\n` });
  commitAsMain(root);
  assert.equal(lineLength(writeFiles(root, { 'agents/builder.md': `  - ${words(45)}\n` })).status, 'PASS');
});

test('a long line inside a fenced code block passes', () => {
  const fenced = ['```text', words(45), '```', '  ~~~~', words(45), '  ~~~', words(45), '  ~~~~', ''].join('\n');
  assert.equal(lineLength(writeFiles(repositoryAtMain(), { 'agents/builder.md': fenced })).status, 'PASS');
});

test('a long line after a closed code block fails on its own line number', () => {
  const closed = ['```', 'code', '```', '```inline``` span', words(40), ''].join('\n');
  const { status, detail } = lineLength(writeFiles(repositoryAtMain(), { 'agents/builder.md': closed }));
  assert.equal(status, 'FAIL');
  assert.match(detail, /agents\/builder\.md:5 /);
});

test('an indented line that is not a list item fails as wrapped', () => {
  const { status, detail } = lineLength(writeFiles(repositoryAtMain(), { 'agents/builder.md': '- First part\n  second part\n' }));
  assert.equal(status, 'FAIL');
  assert.match(detail, /agents\/builder\.md:2 \(wrapped\)/);
});

test('a lowercase list item after a list item fails as lowercase', () => {
  const { status, detail } = lineLength(writeFiles(repositoryAtMain(), { 'agents/builder.md': '- Report a hanging check\n- never retry it.\n' }));
  assert.equal(status, 'FAIL');
  assert.match(detail, /agents\/builder\.md:2 \(lowercase\)/);
  assert.match(detail, /join/);
});

test('words inside inline code do not count toward the limit', () => {
  const root = writeFiles(repositoryAtMain(), { 'agents/builder.md': `- ${words(39)} \`${words(5)}\`\n` });
  assert.equal(lineLength(root).status, 'PASS');
});

test('40 words outside inline code fail with their own count', () => {
  const { status, detail } = lineLength(writeFiles(repositoryAtMain(), { 'agents/builder.md': `- ${words(40)} \`${words(5)}\`\n` }));
  assert.equal(status, 'FAIL');
  assert.match(detail, /agents\/builder\.md:1 \(40 words\)/);
});

test('indented list items, indented frontmatter and indented table rows pass', () => {
  const text = ['---', 'name: x', 'description: a', '  more', '---', '- Rule', '  - Nested rule', '  | a | b |', ''].join('\n');
  assert.equal(lineLength(writeFiles(repositoryAtMain(), { 'agents/builder.md': text })).status, 'PASS');
});
