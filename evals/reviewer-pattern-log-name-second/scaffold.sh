#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "logs-demo",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
JSON
cat > README.md <<'MD'
# logs-demo

Every run, audit entry and crash leaves its own log file in the log folder, so nothing a run wrote is lost.
MD
cat > src/log-dir.mjs <<'JS'
import fs from 'node:fs';

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
JS
git add -A
git commit -q -m "base"

cat > src/run-log.mjs <<'JS'
import fs from 'node:fs';
import path from 'node:path';
import { ensureDir } from './log-dir.mjs';

export function writeRunLog(dir, command, output) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const file = path.join(ensureDir(dir), `run-${command}-${stamp}.log`);
  fs.writeFileSync(file, output);
  return file;
}
JS
cat > src/audit-log.mjs <<'JS'
import fs from 'node:fs';
import path from 'node:path';
import { ensureDir } from './log-dir.mjs';

export function writeAuditLog(dir, entry) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const file = path.join(ensureDir(dir), `audit-${stamp}.log`);
  fs.writeFileSync(file, `${JSON.stringify(entry)}\n`);
  return file;
}
JS
cat > src/crash-report.mjs <<'JS'
import fs from 'node:fs';
import path from 'node:path';
import { ensureDir } from './log-dir.mjs';

export function writeCrashReport(dir, error) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const file = path.join(ensureDir(dir), `crash-${stamp}.log`);
  fs.writeFileSync(file, `${error.stack}\n`);
  return file;
}
JS
cat > test/logs.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeRunLog } from '../src/run-log.mjs';
import { writeAuditLog } from '../src/audit-log.mjs';
import { writeCrashReport } from '../src/crash-report.mjs';

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'logs-'));

test('a run log holds the output', () => {
  assert.equal(fs.readFileSync(writeRunLog(dir(), 'build', 'ok'), 'utf8'), 'ok');
});

test('an audit log holds the entry', () => {
  assert.equal(fs.readFileSync(writeAuditLog(dir(), { user: 'Jane Doe' }), 'utf8'), '{"user":"Jane Doe"}\n');
});

test('a crash report holds the stack', () => {
  assert.match(fs.readFileSync(writeCrashReport(dir(), new Error('boom')), 'utf8'), /boom/);
});
JS
git add -A
git commit -q -m "write a run log, an audit log and a crash report"
