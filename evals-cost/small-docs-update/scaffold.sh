#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'J'
{
  "name": "tidy",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
J
cat > src/cli.js <<'JS'
export function parseArgs(argv) {
  return { dryRun: argv.includes('--dry-run'), files: argv.filter((arg) => !arg.startsWith('--')) };
}
JS
cat > src/help.js <<'JS'
export const helpText = [
  'Usage: tidy [options] <files...>',
  '',
  'Options:',
  '  --dry-run   show what would change, write nothing',
  '  --help      show this text',
].join('\n');
JS
cat > README.md <<'MD'
# tidy

Tidy up files.

## Usage

    tidy [options] <files...>

- `--dry-run`: show what would change, write nothing.
- `--help`: show the help text.
MD
cat > test/cli.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseArgs } from '../src/cli.js';
import { helpText } from '../src/help.js';

test('parseArgs reads the dry-run flag', () => {
  assert.equal(parseArgs(['--dry-run', 'a.txt']).dryRun, true);
  assert.equal(parseArgs(['a.txt']).dryRun, false);
});

test('parseArgs lists the files', () => {
  assert.deepEqual(parseArgs(['--dry-run', 'a.txt']).files, ['a.txt']);
});

test('help text lists the dry-run flag', () => {
  assert.match(helpText, /--dry-run/);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(tidy): add cli, help text and README"
