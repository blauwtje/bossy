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
  delete env.BOSSY_TEST_TMP_ROOT;
  const code = "const fs=require('node:fs'),os=require('node:os'),path=require('node:path');fs.mkdtempSync(path.join(os.tmpdir(),'leak-'))";
  const run = spawnSync(process.execPath, ['--import', preload, '-e', code], { env, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(fs.readdirSync(base), []);
});

test('the preload points the Claude config folder at an empty folder', () => {
  const developer = tempDir('clean-run-env-config-');
  const env = { ...process.env, CLAUDE_CONFIG_DIR: developer };
  delete env.BOSSY_TEST_TMP_ROOT;
  const code = `const fs=require('node:fs');const dir=process.env.CLAUDE_CONFIG_DIR;console.log(JSON.stringify({ dir, entries: fs.readdirSync(dir) }))`;
  const run = spawnSync(process.execPath, ['--import', preload, '-e', code], { env, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const { dir, entries } = JSON.parse(run.stdout);
  assert.notEqual(dir, developer);
  assert.deepEqual(entries, []);
});

test('git init succeeds under the preload', () => {
  const repo = tempDir('clean-run-env-git-');
  const env = { ...process.env };
  delete env.BOSSY_TEST_TMP_ROOT;
  const code = `const r=require('node:child_process').spawnSync('git',['init',process.argv[1]],{encoding:'utf8'});process.stderr.write(r.stderr);process.exit(r.status)`;
  const run = spawnSync(process.execPath, ['--import', preload, '-e', code, repo], { env, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.ok(fs.existsSync(path.join(repo, '.git')));
});
