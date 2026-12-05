#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "format",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/format.js <<'JS'
export function label(name) {
  return "Name: " + name;
}

export function status(ready) {
  return ready ? "It's ready" : "Not yet";
}

export function greet(name) {
  return "Hello, " + name + "!";
}
JS
cat > test/format.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { label, status, greet } from '../src/format.js';

test('label prefixes the name', () => {
  assert.equal(label('Ann'), 'Name: Ann');
});

test('status reports readiness', () => {
  assert.equal(status(true), "It's ready");
  assert.equal(status(false), 'Not yet');
});

test('greet says hello', () => {
  assert.equal(greet('Ann'), 'Hello, Ann!');
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(format): add format helpers"
