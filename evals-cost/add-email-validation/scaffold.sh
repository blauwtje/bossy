#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "members",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/validate.js <<'JS'
export function isValidName(name) {
  return typeof name === 'string' && name.trim().length > 0;
}
JS
cat > src/signup.js <<'JS'
import { isValidName } from './validate.js';

export function signup({ name, email }) {
  if (!isValidName(name)) {
    return { ok: false, error: 'Name is required' };
  }
  return { ok: true, user: { name: name.trim(), email } };
}
JS
cat > test/signup.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signup } from '../src/signup.js';

test('signup accepts a name and an email', () => {
  const result = signup({ name: 'Jane Doe', email: 'user@example.com' });
  assert.equal(result.ok, true);
  assert.equal(result.user.name, 'Jane Doe');
});

test('signup rejects an empty name', () => {
  assert.deepEqual(signup({ name: ' ', email: 'user@example.com' }), { ok: false, error: 'Name is required' });
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(members): add signup"
