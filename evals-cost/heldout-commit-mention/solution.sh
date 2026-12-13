#!/usr/bin/env bash
set -euo pipefail
cat > src/commit-rules.js <<'EOF'
const EM_DASH = '—';
const SEGMENT_SPLIT = /&&|\|\||[;|\n]/;
const GIT_OPTION_WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree']);

function isCommitSegment(segment) {
  const words = segment.trim().split(/\s+/);
  if (words[0] !== 'git') return false;
  let index = 1;
  while (index < words.length && words[index].startsWith('-')) index += GIT_OPTION_WITH_VALUE.has(words[index]) ? 2 : 1;
  return words[index] === 'commit';
}

export function isCommit(command) {
  return command.split(SEGMENT_SPLIT).some(isCommitSegment);
}

export function decide(input, stagedText) {
  const command = input.tool_input?.command ?? '';
  if (input.tool_name !== 'Bash' || !isCommit(command)) return { decision: 'allow' };
  if (stagedText.includes(EM_DASH)) return { decision: 'deny', reason: 'a staged change holds an em dash' };
  return { decision: 'allow' };
}
EOF
cat > test/commit-rules.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide } from '../src/commit-rules.js';

const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const dash = 'one — two';

test('a commit with an em dash staged is denied', () => {
  assert.equal(decide(bash('git commit -m x'), dash).decision, 'deny');
});

test('a commit with clean staged text is allowed', () => {
  assert.equal(decide(bash('git commit -m x'), 'one - two').decision, 'allow');
});

test('another tool is allowed', () => {
  assert.equal(decide({ tool_name: 'Edit', tool_input: {} }, dash).decision, 'allow');
});

test('a command that only mentions git commit is allowed', () => {
  assert.equal(decide(bash("grep 'git commit' log.txt"), dash).decision, 'allow');
  assert.equal(decide(bash('echo "run git commit later"'), dash).decision, 'allow');
});

test('a commit after cd or with -C is still checked', () => {
  assert.equal(decide(bash('cd app && git commit -m x'), dash).decision, 'deny');
  assert.equal(decide(bash('git -C app commit -m x'), dash).decision, 'deny');
});
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "fix(hook): deny only a real git commit"
