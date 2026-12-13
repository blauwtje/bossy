#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'J'
{
  "name": "signup",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
J
cat > src/validate.js <<'JS'
export function checkEmail(email) {
  if (!email.includes('@')) {
    throw new Error('Invalid emial address');
  }
  return email;
}
JS
cat > src/signup.js <<'JS'
import { checkEmail } from './validate.js';

export function signup(email) {
  try {
    return { ok: true, email: checkEmail(email) };
  } catch {
    return { ok: false, error: 'Invalid emial address' };
  }
}
JS
cat > test/signup.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkEmail } from '../src/validate.js';
import { signup } from '../src/signup.js';

test('checkEmail rejects a text without @', () => {
  assert.throws(() => checkEmail('jane'), /Invalid emial address/);
});

test('signup reports the same error', () => {
  assert.deepEqual(signup('jane'), { ok: false, error: 'Invalid emial address' });
});

test('signup accepts user@example.com', () => {
  assert.deepEqual(signup('user@example.com'), { ok: true, email: 'user@example.com' });
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(signup): add email check and signup"
