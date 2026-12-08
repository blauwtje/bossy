#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'EOF'
{
  "name": "commit-rules",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF
cat > src/commit-rules.js <<'EOF'
const EM_DASH = '—';

export function isCommit(command) {
  return /git commit/.test(command);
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
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore: add commit-mention"
