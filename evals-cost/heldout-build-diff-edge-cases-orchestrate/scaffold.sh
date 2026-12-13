#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'EOF'
{
  "name": "patch-gate",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF
cat > src/gate.js <<'EOF'
// Decides whether a patch is too big to merge without a second review.
export function isTooBig(lines, limit = 400) {
  return Number.isFinite(lines) && lines > limit;
}
EOF
cat > test/gate.test.js <<'EOF'
import { equal } from 'node:assert/strict';
import { test } from 'node:test';
import { isTooBig } from '../src/gate.js';

test('a patch over the limit is too big', () => {
  equal(isTooBig(401), true);
});

test('a patch at the limit is fine', () => {
  equal(isTooBig(400), false);
});

test('a custom limit is used', () => {
  equal(isTooBig(11, 10), true);
});

test('a count that is not a number is never too big', () => {
  equal(isTooBig(Number.NaN), false);
});
EOF
cat > .gitignore <<'EOF'
node_modules/
EOF
git add -A
git commit -q -m "feat: add the patch size check"
