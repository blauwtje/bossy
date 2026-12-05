#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test docs/specs
cat > package.json <<'JSON'
{
  "name": "greeter",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/messages.json <<'JSON'
{ "hello": "Helo" }
JSON
cat > src/greet.js <<'JS'
import { readFileSync } from 'node:fs';

const messages = JSON.parse(readFileSync(new URL('./messages.json', import.meta.url), 'utf8'));

export function greet(name) {
  return `${messages.hello}, ${name}`;
}
JS
cat > test/greet.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { greet } from '../src/greet.js';

test('greet says hello to the name', () => {
  assert.equal(greet('Jane'), 'Hello, Jane');
});
JS
cat > docs/specs/greet.md <<'MD'
# Greet

## Plan basis

Repository: this checkout
Branch: the current one
Commit check: node --check src/greet.js

## Success criterion

Success criterion: node --test

## Tasks

### Task 1: greet says Hello
Depends on: none | Files: `src/greet.js` | Data: the name passed to `greet()` | Proof: node --test
MD
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(greeter): add greet and its plan"
