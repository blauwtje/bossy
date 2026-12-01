#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test docs/specs
cat > package.json <<'JSON'
{
  "name": "doubler",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/double.js <<'JS'
export function double(value) {
  return value + value + 1;
}
JS
cat > test/double.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { double } from '../src/double.js';

test('double returns twice the value', () => {
  assert.equal(double(4), 8);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(doubler): add double"
cat > docs/specs/double.md <<'MD'
# Double

## Plan basis

Repository: this checkout
Branch: the current one
Commit check: node --check src/double.js

## Success criterion

Success criterion: node --test

## Tasks

### Task 1: double returns twice the value
Depends on: none | Files: `src/double.js` | Data: the value passed to `double()` | Proof: node --test
MD
