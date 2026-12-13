#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test docs
cat > package.json <<'JSON'
{
  "name": "client",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/config.js <<'JS'
export const DEFAULTS = {
  port: 3000,
  retries: 2,
  timeoutMs: 3000,
};
JS
cat > src/client.js <<'JS'
import { DEFAULTS } from './config.js';

export function resolveTimeout(options = {}) {
  return options.timeoutMs ?? 3000;
}

export function describeClient(options = {}) {
  return { timeoutMs: resolveTimeout(options), retries: options.retries ?? DEFAULTS.retries };
}
JS
cat > src/cli.js <<'JS'
export const usage = [
  'Usage: client [options]',
  '  --timeout <ms>  request timeout in ms (default 3000)',
  '  --retries <n>   number of retries (default 2)',
].join('\n');
JS
cat > docs/config.md <<'MD'
# Configuration

| Setting | Default | Meaning |
| --- | --- | --- |
| port | 3000 | port of the local server |
| retries | 2 | number of retries |
| timeoutMs | 3000 | request timeout in milliseconds |
MD
cat > test/config.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULTS } from '../src/config.js';

test('the default timeout is 3000 ms', () => {
  assert.equal(DEFAULTS.timeoutMs, 3000);
});

test('the default port is unchanged', () => {
  assert.equal(DEFAULTS.port, 3000);
});
JS
cat > test/client.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeClient, resolveTimeout } from '../src/client.js';

test('resolveTimeout falls back to 3000 ms', () => {
  assert.equal(resolveTimeout({}), 3000);
});

test('an explicit timeout wins', () => {
  assert.equal(describeClient({ timeoutMs: 500 }).timeoutMs, 500);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore: initial commit"
