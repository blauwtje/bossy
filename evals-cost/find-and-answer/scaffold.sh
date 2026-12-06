#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "tool",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/paths.js <<'JS'
export function configPath(home) {
  return `${home}/.toolrc.json`;
}
JS
cat > src/config.js <<'JS'
import fs from 'node:fs';

export const DEFAULTS = { port: 8080, verbose: false };

export function readConfig(file) {
  if (!fs.existsSync(file)) {
    return DEFAULTS;
  }
  return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
}
JS
cat > src/index.js <<'JS'
import { readConfig } from './config.js';
import { configPath } from './paths.js';

export function start(home) {
  const config = readConfig(configPath(home));
  return `listening on ${config.port}`;
}
JS
cat > test/config.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start } from '../src/index.js';

test('start uses the default port when no config file exists', () => {
  assert.equal(start('/nonexistent-home'), 'listening on 8080');
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(tool): add config and start"
