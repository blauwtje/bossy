#!/usr/bin/env bash
set -euo pipefail
cat > src/style.js <<'EOF'
export const MAX_RULES = 12;

export function validateStyle(style) {
  for (const field of ['likes', 'dislikes']) {
    const value = style[field];
    if (!Array.isArray(value) || value.some((rule) => typeof rule !== 'string') || value.length > MAX_RULES) {
      throw new Error(`${field} must be at most ${MAX_RULES} strings`);
    }
  }
  return style;
}

export function applyChange(current, before, after) {
  const removed = before.filter((rule) => !after.includes(rule));
  const added = after.filter((rule) => !before.includes(rule) && !current.includes(rule));
  return [...current.filter((rule) => !removed.includes(rule)), ...added].slice(-MAX_RULES);
}

export function learn(current, before, after) {
  return {
    likes: applyChange(current.likes, before.likes, after.likes),
    dislikes: applyChange(current.dislikes, before.dislikes, after.dislikes)
  };
}
EOF
cat > test/style.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyChange, learn, validateStyle } from '../src/style.js';

test('a new rule is added after the current ones', () => {
  assert.deepEqual(applyChange(['zware katoen'], [], ['geen logo']), ['zware katoen', 'geen logo']);
});

test('a rule the feedback removed is dropped', () => {
  assert.deepEqual(applyChange(['zware katoen', 'geen logo'], ['geen logo'], []), ['zware katoen']);
});

test('learn changes likes and dislikes apart', () => {
  const style = learn({ likes: ['blauw'], dislikes: [] }, { likes: [], dislikes: [] }, { likes: ['groen'], dislikes: ['glans'] });
  assert.deepEqual(style, { likes: ['blauw', 'groen'], dislikes: ['glans'] });
});

test('validateStyle refuses more than 12 rules', () => {
  assert.throws(() => validateStyle({ likes: Array.from({ length: 13 }, (_, index) => `regel ${index}`), dislikes: [] }), /likes must be at most 12 strings/);
});

test('learned rules stay at 12, the newest winning', () => {
  const current = Array.from({ length: 12 }, (_, index) => `regel ${index}`);
  const merged = applyChange(current, [], ['nieuw']);
  assert.equal(merged.length, 12);
  assert.equal(merged.at(-1), 'nieuw');
  assert.equal(merged.includes('regel 0'), false);
});
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "fix(style): keep at most 12 learned rules per list"
