import { readFileSync } from 'node:fs';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { gitRecords, gitText } from '#git';

const TASK_HEADING = /^### Task(?![a-z])/;
const SECTION_HEADING = /^#{1,3} /;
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
      tasks.push(TASK_HEADING.test(line) ? { heading: line.trim(), number: TASK_NUMBER.exec(line)?.[1], paths: [], proof: undefined } : undefined);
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

function readPlan(planPath) {
  try {
    return readFileSync(planPath, 'utf8');
  } catch (error) {
    console.error(`cannot read the plan ${planPath} (${error.code}): pass the path of an existing plan file`);
    process.exit(2);
  }
}

const isTrivialProof = (proof = '') => proof.split(COMMAND_SEPARATOR).every((command) => TRIVIAL_COMMAND.test(command.trim()));

function changedFiles(base) {
  const root = gitText('.', ['rev-parse', '--show-toplevel']);
  const changed = [...gitRecords(root, ['diff', '--name-only', '-z', base]), ...gitRecords(root, ['ls-files', '-z', '--others', '--exclude-standard'])];
  return [...new Set(changed)].filter((file) => !file.endsWith('.md'));
}

const isCovered = (file, paths) => paths.some((path) => (path.endsWith('/') ? file.startsWith(path) : file === path));

const USAGE = 'usage: bossy cover <plan> --base <ref> [--task <n>] | bossy cover <plan> --proofs';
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

const tasks = parseTasks(readPlan(positionals[0]));
if (tasks.length === 0) {
  console.log(`NO TASKS ${positionals[0]}: add a "### Task <n>: <title>" heading per task, with "Files:" (each path in backticks) and "Proof:" (one command) below it`);
  process.exit(1);
}

const unnumbered = tasks.filter((task) => task.number === undefined);
if (unnumbered.length > 0) {
  for (const task of unnumbered) console.log(`NO NUMBER "${task.heading}": write the heading as "### Task <n>: <title>"`);
  process.exit(1);
}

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
