import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const moduleUrl = pathToFileURL(path.join(process.cwd(), 'src/run-cli.js')).href;

function early(operation) {
  const script = `
    const { runCli } = await import(${JSON.stringify(moduleUrl)});
    try {
      await runCli(process.execPath, ['-e', ''], 'x'.repeat(4 * 1024 * 1024), ${JSON.stringify(operation)});
      console.log('RESOLVED');
    } catch (error) {
      console.log('REJECTED ' + error.message);
    }
  `;
  return spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', timeout: 30000 });
}

test('a command that exits before reading a large prompt rejects with the operation name and the process lives', () => {
  for (let round = 0; round < 3; round += 1) {
    const result = early('rank offers');
    assert.equal(result.status, 0, `the process crashed: ${result.stderr}`);
    assert.match(result.stdout, /^REJECTED .*rank offers/m);
  }
});

test('a normal run still returns the output', async () => {
  const { runCli } = await import(moduleUrl);
  assert.equal(await runCli(process.execPath, ['-e', 'process.stdin.pipe(process.stdout)'], 'ok', 'rank'), 'ok');
});
