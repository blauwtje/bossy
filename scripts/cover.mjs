import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { parseArgs } from 'node:util';

const TASK_HEADING = /^### Task /;
const SECTION_HEADING = /^#{1,3} /;
const MAX_BUFFER_BYTES = 64 * 1024 * 1024;
const FILES_FIELD = /\bFiles:([^|]*)/;
const BACKTICKED = /`([^`]+)`/g;

const TASK_NUMBER = /^### Task (\d+)/;
const PROOF_FIELD = /\bProof:(.*?)(?: \| (?:Depends on|Files|Data|Proof|Model|Red):|$)/;
const COMMAND_SEPARATOR = /&&|\||;/;
const TRIVIAL_COMMAND = /^(?:|true|:|exit 0|(?:echo|printf)(?:\s.*)?)$/;

function parseTasks(planText) {
  const tasks = [];
  for (const line of planText.replaceAll('\r\n', '\n').split('\n')) {
    if (SECTION_HEADING.test(line)) {
      tasks.push(TASK_HEADING.test(line) ? { number: TASK_NUMBER.exec(line)?.[1], paths: [], proof: undefined } : undefined);
    }
    const task = tasks.at(-1);
    if (!task) continue;
    const files = FILES_FIELD.exec(line);
    if (files) task.paths.push(...[...files[1].matchAll(BACKTICKED)].map((match) => match[1]));
    const proof = PROOF_FIELD.exec(line);
    if (proof) task.proof = proof[1].trim();
  }
  return tasks.filter(Boolean);
}

const isTrivialProof = (proof = '') => proof.split(COMMAND_SEPARATOR).every((command) => TRIVIAL_COMMAND.test(command.trim()));

const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const git = (...args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', maxBuffer: MAX_BUFFER_BYTES }).split('\0').filter(Boolean);

function changedFiles(base) {
  const changed = [...git('diff', '--name-only', '-z', base), ...git('ls-files', '-z', '--others', '--exclude-standard')];
  return [...new Set(changed)].filter((file) => !file.endsWith('.md'));
}

const isCovered = (file, paths) => paths.some((path) => (path.endsWith('/') ? file.startsWith(path) : file === path));

const USAGE = 'usage: node scripts/cover.mjs <plan> --base <ref> [--task <n>] | node scripts/cover.mjs <plan> --proofs';
const { values, positionals } = parseArgs({
  options: { base: { type: 'string' }, task: { type: 'string' }, proofs: { type: 'boolean' } },
  allowPositionals: true
});
const isProofsMode = values.proofs === true;
const isBaseValid = values.base && !values.base.startsWith('-');
const isUsageValid = positionals.length === 1 && (isProofsMode ? !values.base && !values.task : isBaseValid);
if (!isUsageValid) {
  console.error(USAGE);
  process.exit(2);
}

const tasks = parseTasks(readFileSync(positionals[0], 'utf8'));

if (isProofsMode) {
  const trivial = tasks.filter((task) => isTrivialProof(task.proof));
  for (const task of trivial) console.log(`TRIVIAL PROOF Task ${task.number}: ${task.proof ?? ''}`);
  if (trivial.length > 0) process.exitCode = 1;
  else console.log(`OK ${tasks.length} proofs`);
} else {
  const scoped = values.task === undefined ? tasks : tasks.filter((task) => task.number === values.task);
  if (scoped.length === 0) {
    console.error(`unknown task ${values.task}\n${USAGE}`);
    process.exit(2);
  }
  const paths = scoped.flatMap((task) => task.paths);
  const uncovered = changedFiles(values.base).filter((file) => !isCovered(file, paths));
  if (uncovered.length > 0) {
    for (const file of uncovered) console.log(`NO RULE ${file}`);
    process.exitCode = 1;
  } else {
    console.log(`OK every changed file is in a task's Files: (${paths.length} paths)`);
  }
}
