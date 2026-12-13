#!/usr/bin/env bash
set -euo pipefail
cat >> src/validate.js <<'JS'

export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
JS
cat > src/signup.js <<'JS'
import { isValidEmail, isValidName } from './validate.js';

export function signup({ name, email }) {
  if (!isValidName(name)) {
    return { ok: false, error: 'Name is required' };
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Invalid email address' };
  }
  return { ok: true, user: { name: name.trim(), email } };
}
JS
cat >> test/signup.test.js <<'JS'

test('signup rejects an invalid email', () => {
  assert.deepEqual(signup({ name: 'Jane Doe', email: 'user@example' }), { ok: false, error: 'Invalid email address' });
  assert.deepEqual(signup({ name: 'Jane Doe', email: 'userexample.com' }), { ok: false, error: 'Invalid email address' });
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(members): reject invalid email addresses"
