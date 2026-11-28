import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { tempDir } from './harness.mjs';

const preload = pathToFileURL(path.resolve(import.meta.dirname, 'clean-run-env.mjs')).href;

test('the preload removes every temp folder its process creates', () => {
  const base = tempDir('clean-run-env-');
  const env = { ...process.env, TMPDIR: base };
  delete env.EXO_TEST_TMP_ROOT;
  const code = "const fs=require('node:fs'),os=require('node:os'),path=require('node:path');fs.mkdtempSync(path.join(os.tmpdir(),'leak-'))";
  const run = spawnSync(process.execPath, ['--import', preload, '-e', code], { env, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(fs.readdirSync(base), []);
});

test('the preload points the Claude config folder at an empty folder', () => {
  const developer = tempDir('clean-run-env-config-');
  fs.writeFileSync(path.join(developer, 'settings.json'), JSON.stringify({ pluginConfigs: { exo: { options: { specs: 'issues' } } } }));
  const env = { ...process.env, CLAUDE_CONFIG_DIR: developer };
  delete env.EXO_TEST_TMP_ROOT;
  const code = `console.log(process.env.CLAUDE_CONFIG_DIR)`;
  const run = spawnSync(process.execPath, ['--import', preload, '--input-type=module', '-e', code], { env, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.notEqual(run.stdout.trim(), developer);
});
