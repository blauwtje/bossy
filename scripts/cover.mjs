import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { parseArgs } from 'node:util';

const TASK_HEADING = /^### Task /;
const SECTION_HEADING = /^#{1,3} /;
const MAX_BUFFER_BYTES = 64 * 1024 * 1024;
const FILES_FIELD = /\bFiles:([^|]*)/;
const BACKTICKED = /`([^`]+)`/g;

function taskPaths(planText) {
  const paths = [];
  let isInTask = false;
  for (const line of planText.replaceAll('\r\n', '\n').split('\n')) {
    if (SECTION_HEADING.test(line)) isInTask = TASK_HEADING.test(line);
    const field = isInTask && FILES_FIELD.exec(line);
    if (field) paths.push(...[...field[1].matchAll(BACKTICKED)].map((match) => match[1]));
  }
  return paths;
}

const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const git = (...args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', maxBuffer: MAX_BUFFER_BYTES }).split('\0').filter(Boolean);

function changedFiles(base) {
  const changed = [...git('diff', '--name-only', '-z', base), ...git('ls-files', '-z', '--others', '--exclude-standard')];
  return [...new Set(changed)].filter((file) => !file.endsWith('.md'));
}

const isCovered = (file, paths) => paths.some((path) => (path.endsWith('/') ? file.startsWith(path) : file === path));

const { values, positionals } = parseArgs({ options: { base: { type: 'string' } }, allowPositionals: true });
if (positionals.length !== 1 || !values.base || values.base.startsWith('-')) {
  console.error('usage: node scripts/cover.mjs <plan> --base <ref>');
  process.exit(2);
}

const paths = taskPaths(readFileSync(positionals[0], 'utf8'));
const uncovered = changedFiles(values.base).filter((file) => !isCovered(file, paths));
if (uncovered.length > 0) {
  for (const file of uncovered) console.log(`NO RULE ${file}`);
  process.exitCode = 1;
} else {
  console.log(`OK every changed file is in a task's Files: (${paths.length} paths)`);
}
