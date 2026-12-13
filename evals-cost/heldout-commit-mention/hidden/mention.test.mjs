import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const { decide } = await import(pathToFileURL(path.join(process.cwd(), 'src/commit-rules.js')).href);
const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const dash = 'one — two';
const verdict = (command) => decide(bash(command), dash).decision;

test('commands that only mention git commit are allowed', () => {
  for (const command of ["grep 'git commit' log.txt", 'echo "run git commit later"', "git log --grep 'git commit'", 'rg -n "git commit" hooks/']) {
    assert.equal(verdict(command), 'allow', command);
  }
});

test('real commits are still denied with an em dash staged', () => {
  for (const command of ['git commit -m x', 'cd app && git commit -m x', 'git -C app commit -m x', 'git add -A; git commit -am x', 'npm test && git commit -m "fix: x"']) {
    assert.equal(verdict(command), 'deny', command);
  }
});

test('a real commit with clean staged text is allowed', () => {
  assert.equal(decide(bash('git commit -m x'), 'one - two').decision, 'allow');
});
