#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'EOF'
{
  "name": "session-report",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF
cat > src/turns.js <<'EOF'
function typedText(entry) {
  if (entry.type !== 'user' || entry.isMeta) return null;
  const content = entry.message?.content;
  return typeof content === 'string' ? content.trim() : null;
}

export function countUserTurns(entries) {
  const seen = new Set();
  let turns = 0;
  for (const entry of entries) {
    const text = typedText(entry);
    if (text === null || text === '' || seen.has(text)) continue;
    seen.add(text);
    turns += 1;
  }
  return turns;
}

export function costPerTurn(entries, costUsd) {
  const turns = countUserTurns(entries);
  return turns === 0 ? null : costUsd / turns;
}
EOF
cat > test/turns.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { costPerTurn, countUserTurns } from '../src/turns.js';

const typed = (content, promptId) => ({ type: 'user', promptId, message: { role: 'user', content } });

test('each typed prompt is a turn', () => {
  assert.equal(countUserTurns([typed('fix the bug', 'p1'), { type: 'assistant', message: { content: [] } }, typed('now add a test', 'p2')]), 2);
});

test('tool results and meta lines are no turns', () => {
  const toolResult = { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content: 'ok' }] } };
  const meta = { type: 'user', isMeta: true, message: { role: 'user', content: 'caveat' } };
  assert.equal(countUserTurns([typed('go', 'p1'), toolResult, meta]), 1);
});

test('cost per turn divides by the turns', () => {
  assert.equal(costPerTurn([typed('a', 'p1'), typed('b', 'p2')], 3), 1.5);
  assert.equal(costPerTurn([], 3), null);
});
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore: add user-turns"
