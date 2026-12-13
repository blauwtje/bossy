#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src/clients test
cat > package.json <<'JSON'
{
  "name": "fetchers",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/config.js <<'JS'
export const DEFAULTS = { retryLimit: 3, timeoutMs: 5000 };

export function resolveOptions(options = {}) {
  return { ...DEFAULTS, ...options };
}
JS
cat > src/retry.js <<'JS'
import { resolveOptions } from './config.js';

export function withRetry(task, options) {
  const { retryLimit } = resolveOptions(options);
  let attempts = 0;
  for (;;) {
    attempts += 1;
    try {
      return { value: task(attempts), attempts };
    } catch (error) {
      if (attempts > retryLimit) throw error;
    }
  }
}
JS
cat > src/validate.js <<'JS'
export function validateOptions(options) {
  if (!Number.isInteger(options.retryLimit) || options.retryLimit < 0) {
    throw new Error('retryLimit must be a whole number of 0 or more');
  }
  return options;
}
JS
cat > src/describe.js <<'JS'
import { resolveOptions } from './config.js';

export function describeOptions(options) {
  const resolved = resolveOptions(options);
  return `retries: ${resolved.retryLimit}, timeout: ${resolved.timeoutMs} ms`;
}
JS
clients=(http queue mail search storage billing webhook metrics)
limits=(2 5 1 4 3 2 6 0)
for i in 0 1 2 3 4 5 6 7; do
  name=${clients[$i]}
  cat > "src/clients/$name.js" <<JS
import { withRetry } from '../retry.js';
import { validateOptions } from '../validate.js';

export const ${name}Defaults = { retryLimit: ${limits[$i]}, timeoutMs: $((1000 + i * 500)) };

export function ${name}Call(task, options = {}) {
  const merged = validateOptions({ ...${name}Defaults, ...options });
  return withRetry(task, { retryLimit: merged.retryLimit, timeoutMs: merged.timeoutMs });
}
JS
done
cat > test/retry.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withRetry } from '../src/retry.js';
import { describeOptions } from '../src/describe.js';
import { validateOptions } from '../src/validate.js';
import { httpCall, httpDefaults } from '../src/clients/http.js';

function failUntil(succeedOn) {
  return (attempt) => {
    if (attempt < succeedOn) throw new Error('attempt ' + attempt + ' failed');
    return 'ok';
  };
}

test('withRetry tries retryLimit extra times', () => {
  assert.equal(withRetry(failUntil(3), { retryLimit: 2 }).attempts, 3);
  assert.throws(() => withRetry(failUntil(4), { retryLimit: 2 }));
});

test('describeOptions shows the default retry limit', () => {
  assert.equal(describeOptions({}), 'retries: 3, timeout: 5000 ms');
});

test('validateOptions refuses a negative retryLimit', () => {
  assert.throws(() => validateOptions({ retryLimit: -1 }));
});

test('httpCall uses its own retryLimit default', () => {
  assert.equal(httpDefaults.retryLimit, 2);
  assert.equal(httpCall(failUntil(3)).attempts, 3);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(fetchers): add retrying clients"
