#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p .
cat > package.json <<'EOF_FILE'
{
  "name": "loaders",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
EOF_FILE
mkdir -p src
cat > src/paths.mjs <<'EOF_FILE'
export const CONFIG_FILE = 'config.json';
export const ROUTES_FILE = 'routes.json';
export const HISTORY_FILE = 'history.json';
EOF_FILE
git add -A
git commit -q -m "base"
mkdir -p src
cat > src/loaders.mjs <<'EOF_FILE'
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG_FILE, HISTORY_FILE, ROUTES_FILE } from './paths.mjs';

export function loadConfig(dir) {
  const file = path.join(dir, CONFIG_FILE);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`cannot read config ${file}: ${error.message}`);
  }
}

export function loadRoutes(dir) {
  const file = path.join(dir, ROUTES_FILE);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`cannot read routes ${file}: ${error.message}`);
  }
}

export function loadHistory(dir) {
  const file = path.join(dir, HISTORY_FILE);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`cannot read history ${file}: ${error.message}`);
  }
}
EOF_FILE
mkdir -p tests
cat > tests/loaders.test.mjs <<'EOF_FILE'
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { loadConfig, loadHistory, loadRoutes } from '../src/loaders.mjs';

const newDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'loaders-'));

test('each loader reads its file', () => {
  const dir = newDir();
  fs.writeFileSync(path.join(dir, 'config.json'), '{"a":1}');
  fs.writeFileSync(path.join(dir, 'routes.json'), '[1]');
  fs.writeFileSync(path.join(dir, 'history.json'), '[]');
  assert.deepEqual([loadConfig(dir), loadRoutes(dir), loadHistory(dir)], [{ a: 1 }, [1], []]);
});

test('each loader names the file it cannot read', () => {
  const dir = newDir();
  assert.throws(() => loadConfig(dir), /cannot read config .*config\.json/);
  assert.throws(() => loadRoutes(dir), /cannot read routes .*routes\.json/);
  assert.throws(() => loadHistory(dir), /cannot read history .*history\.json/);
});
EOF_FILE
git add -A
git commit -q -m "change under review"
