import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { checkTextRules } from '../scripts/checks/text-rules.mjs';
import { checkOutcome, failures } from './check-outcome.mjs';

const EM_DASH = String.fromCodePoint(0x2014);
const unixPath = (topFolder, segment) => ['', topFolder, segment, 'code'].join('/');
const windowsPath = (separator, segment) => ['C:', 'Users', segment].join(separator);

const runRule = (ruleName) => (files) => checkOutcome((report, repository) => checkTextRules({
  assert: (ok, name, details) => name === ruleName && report.assert(ok, name, details)
}, repository), files);

test('every rule fails on a tree with nothing to inspect', () => {
  const found = failures(checkTextRules, {});
  assert.deepEqual(found.map((entry) => entry.name), ['invisible unicode', 'em dash', 'personal paths', 'no comments']);
  for (const entry of found) assert.match(entry.detail, /inspected nothing/);
});

describe('em dash', () => {
  const run = runRule('em dash');

  test('a clean file passes', () => {
    const result = run({ 'a.md': 'plain - text\n' });
    assert.equal(result.ok, true, result.detail);
  });

  test('an em-dash fails with its path and line', () => {
    const result = run({ 'docs/a.md': `one\ntwo ${EM_DASH} three\n` });
    assert.equal(result.ok, false);
    assert.match(result.detail, /docs\/a\.md:2/);
  });
});

describe('invisible unicode', () => {
  const run = runRule('invisible unicode');

  test('a clean file passes', () => {
    const result = run({ 'a.md': 'plain text\n' });
    assert.equal(result.ok, true, result.detail);
  });

  test('a zero width space fails with its path, line and code point', () => {
    const result = run({ 'docs/a.md': `one\ntw\u200Bo\n` });
    assert.match(result.detail, /docs\/a\.md:2 U\+200B/);
  });

  test('a bidi override fails in a file that is not JavaScript', () => {
    const result = run({ 'skills/a/SKILL.md': `text \u202E text\n` });
    assert.match(result.detail, /SKILL\.md:1 U\+202E/);
  });

  test('a tag character fails', () => {
    const result = run({ 'a.txt': `x\u{E0041}\n` });
    assert.match(result.detail, /a\.txt:1 U\+E0041/);
  });

  test('a file with a NUL byte is skipped', () => {
    const result = run({ 'a.bin': `\0\u200B` });
    assert.equal(result.ok, true, result.detail);
  });

  test('a file under a dotted folder is skipped', () => {
    const result = run({ '.github/a.md': `\u200B`, 'b.md': 'plain' });
    assert.equal(result.ok, true, result.detail);
  });
});

describe('no comments', () => {
  const run = runRule('no comments');

  test('code without a comment line passes', () => {
    const result = run({ 'scripts/a.mjs': 'const url = "http://x"; // trailing\nexport const a = 1;\n' });
    assert.equal(result.ok, true, result.detail);
  });

  test('a line comment fails with its path and line', () => {
    const result = run({ 'scripts/a.mjs': 'const a = 1;\n  // why\n' });
    assert.equal(result.ok, false);
    assert.match(result.detail, /scripts\/a\.mjs:2/);
  });

  test('a block comment opener fails in tests too', () => {
    const result = run({ 'tests/a.test.mjs': '\t/* note */\n' });
    assert.match(result.detail, /tests\/a\.test\.mjs:1/);
  });

  test('a shebang passes', () => {
    const result = run({ 'scripts/a.mjs': '#!/usr/bin/env node\nconst a = 1;\n' });
    assert.equal(result.ok, true, result.detail);
  });

  test('a comment outside scripts and tests passes', () => {
    const result = run({ 'src/a.mjs': '// why\n', 'scripts/b.mjs': 'export const b = 1;\n' });
    assert.equal(result.ok, true, result.detail);
  });
});

describe('personal paths', () => {
  const run = runRule('personal paths');

  test('a file without a path passes', () => {
    const result = run({ 'a.md': 'plain text\n' });
    assert.equal(result.ok, true, result.detail);
  });

  test('a users path with a personal segment fails with its path and line', () => {
    const result = run({ 'docs/a.md': `one\nsee ${unixPath('Users', 'jane')}\n` });
    assert.match(result.detail, /docs\/a\.md:2 \/Users\/jane/);
  });

  test('a home path with a personal segment fails', () => {
    const result = run({ 'a.txt': unixPath('home', 'jane') });
    assert.match(result.detail, /a\.txt:1 \/home\/jane/);
  });

  test('a drive path fails with each separator form', () => {
    for (const separator of ['\\', '\\\\', '/']) {
      const result = run({ 'a.txt': windowsPath(separator, 'jane') });
      assert.match(result.detail, /a\.txt:1 C:.*jane/, separator);
    }
  });

  test('a segment inside a longer path passes', () => {
    const nested = (topFolder) => ['src', topFolder, 'index.md'].join('/');
    const result = run({ 'a.md': `${nested('home')} ${nested('Users')}` });
    assert.equal(result.ok, true, result.detail);
  });

  test('a lowercase drive path fails and a lowercase placeholder passes', () => {
    const lower = (segment) => ['c:', 'users', segment, 'code'].join('\\');
    assert.match(run({ 'a.txt': lower('jane') }).detail, /a\.txt:1/);
    const placeholder = run({ 'a.txt': lower('USER') });
    assert.equal(placeholder.ok, true, placeholder.detail);
  });

  test('the placeholder segment you passes', () => {
    const result = run({ 'a.md': unixPath('Users', 'you') });
    assert.equal(result.ok, true, result.detail);
  });

  test('an angle bracket form passes', () => {
    const result = run({ 'a.md': unixPath('Users', '<name>') });
    assert.equal(result.ok, true, result.detail);
  });
});
