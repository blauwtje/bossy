#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test docs/specs
cat > package.json <<'JSON'
{
  "name": "sums",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/sum.js <<'JS'
export function sum(values) {
  return values.reduce((total, value) => total + value, 1);
}
JS
cat > test/sum.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sum } from '../src/sum.js';

test('sum adds the values', () => {
  assert.equal(sum([1, 2, 3]), 6);
});
JS
cat > docs/specs/sum.md <<'MD'
# Sum

## Plan basis

Repository: this checkout
Branch: the current one
Commit check: node --check src/sum.js

## Success criterion

Success criterion: node --test

## Tasks

### Task 1: start the sum from 0
Depends on: none | Files: `src/sum.js` | Data: the values passed to `sum()` | Proof: node --test
MD
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(sum): add sum"
