#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'EOF'
{
  "name": "ranker",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF
cat > src/run-cli.js <<'EOF'
import { spawn } from 'node:child_process';

export function runCli(command, args, input, operation) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (error) => reject(new Error(`${operation} failed: ${error.message}`)));
    child.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`${operation} failed: exit ${code} ${stderr}`.trim()));
    });
    child.stdin.end(input);
  });
}
EOF
cat > test/run-cli.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runCli } from '../src/run-cli.js';

test('runCli returns what the command prints', async () => {
  const output = await runCli(process.execPath, ['-e', 'process.stdin.pipe(process.stdout)'], 'ranked', 'rank');
  assert.equal(output, 'ranked');
});

test('a failing command rejects with the operation name', async () => {
  await assert.rejects(runCli(process.execPath, ['-e', 'process.exit(3)'], '', 'rank'), /rank failed: exit 3/);
});
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore: add stdin-epipe"
