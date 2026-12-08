#!/usr/bin/env bash
set -euo pipefail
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
    child.stdin.on('error', (error) => reject(new Error(`${operation} failed: stdin ${error.message}`)));
    child.on('close', (code) => {
      if (code === 0 && !child.stdin.errored) resolve(stdout);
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

test('a command that exits before reading a large prompt rejects instead of crashing', async () => {
  await assert.rejects(runCli(process.execPath, ['-e', ''], 'x'.repeat(2 * 1024 * 1024), 'rank'), /rank failed/);
});
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "fix(cli): reject on a stdin error instead of crashing"
