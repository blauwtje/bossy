import process from 'node:process';
import { parseArgs } from 'node:util';
import { gitResult } from '#git';
import { scopeOf, textOf } from './lib/diff-scope.mjs';

const USAGE = 'usage: node scripts/diff-scope.mjs [--base <ref>] [--json]';

function fail(message) {
  console.error(`diff-scope: ${message}. ${USAGE}`);
  process.exit(2);
}

let values;
try {
  ({ values } = parseArgs({ options: { base: { type: 'string', default: 'HEAD' }, json: { type: 'boolean', default: false } } }));
} catch (error) {
  fail(error.message.split('\n')[0].replace(/\.$/, ''));
}

const top = gitResult(process.cwd(), ['rev-parse', '--show-toplevel']);
if (top.status !== 0) fail('not inside a git repository, so run it from one');
const root = top.stdout.trim();

const known = !values.base.startsWith('-') && gitResult(root, ['rev-parse', '--verify', '--quiet', `${values.base}^{commit}`]).status === 0;
if (!known) fail(`unknown ref '${values.base}', so pass an existing commit with --base <ref>`);

const scope = scopeOf(root, values.base);
process.stdout.write(values.json ? `${JSON.stringify(scope, null, 2)}\n` : textOf(scope));
