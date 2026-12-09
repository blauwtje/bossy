import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assertNoProblems } from '../lib/report.mjs';

const SCAFFOLD = /^evals-cost\/([^/]+)\/scaffold\.sh$/;
const MIN_ANSWER_LINE = 20;
const STEP_TIMEOUT_MS = 120_000;
const MAX_BUFFER = 256 * 1024 * 1024;
const DIFF_BODY = /^[-+ ]/;

const NO_AUTO_MAINTENANCE = { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'maintenance.auto', GIT_CONFIG_VALUE_0: 'false' };

function run(command, args, cwd) {
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))), ...NO_AUTO_MAINTENANCE };
  return spawnSync(command, args, { cwd, env, encoding: 'utf8', timeout: STEP_TIMEOUT_MS, maxBuffer: MAX_BUFFER });
}

function failure(result) {
  const text = `${result.stderr ?? ''}${result.stdout ?? ''}`.trim().split('\n').slice(-3).join(' | ');
  return `exit ${result.status ?? result.signal ?? 'error'}${text ? `: ${text}` : ''}`;
}

function workspaceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === '.git' ? [] : workspaceFiles(full);
    return entry.isFile() ? [full] : [];
  });
}

const trimmedLines = (text) => text.split('\n').map((line) => line.trim());
const posix = (file) => file.split(path.sep).join('/');

function answerOf(workspace, before) {
  run('git', ['add', '-A'], workspace);
  const diff = run('git', ['diff', '--no-color', '--unified=0', before], workspace).stdout ?? '';
  const added = new Map();
  const removed = new Set();
  let target = null;
  let isHeader = false;
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) isHeader = true;
    else if (line.startsWith('@@')) isHeader = false;
    else if (isHeader) target = line.startsWith('+++ ') ? (line.startsWith('+++ b/') ? line.slice(6) : null) : target;
    else if (line.startsWith('-')) removed.add(line.slice(1).trim());
    else if (line.startsWith('+') && target) added.set(line.slice(1).trim(), new Set([...(added.get(line.slice(1).trim()) ?? []), target]));
  }
  return [...added].filter(([line]) => line.length >= MIN_ANSWER_LINE && !removed.has(line));
}

function leaksOf(scaffolded, answer) {
  const places = new Map();
  const scaffoldLines = new Map();
  const note = (line, file, place) => {
    if (!places.has(line)) places.set(line, []);
    places.get(line).push({ file, place });
  };
  for (const file of workspaceFiles(scaffolded)) {
    const text = fs.readFileSync(file, 'latin1');
    if (text.includes('\0')) continue;
    const name = posix(path.relative(scaffolded, file));
    scaffoldLines.set(name, new Set(trimmedLines(text)));
    for (const line of trimmedLines(text)) note(line, name, `file ${name}`);
  }
  const history = run('git', ['log', '-p', '--all', '--no-color'], scaffolded).stdout ?? '';
  let current = null;
  let isHeader = false;
  for (const line of history.split('\n')) {
    if (line.startsWith('diff --git ')) isHeader = true;
    else if (line.startsWith('@@')) isHeader = false;
    else if (isHeader) current = /^[-+]{3} [ab]\/(.*)$/.exec(line)?.[1] ?? current;
    else if (DIFF_BODY.test(line)) note(line.slice(1).trim(), current, 'git history');
  }
  return answer.flatMap(([line, receivers]) => {
    const found = (places.get(line) ?? []).find((entry) => !(receivers.has(entry.file) && scaffoldLines.get(entry.file)?.has(line)));
    return found ? [{ line, place: found.place }] : [];
  });
}

function inspect(repository, cases) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bossy-scaffold-leak-'));
  try {
    const first = cases[0];
    const solution = cases.map((name) => repository.join('evals-cost', name, 'solution.sh')).find((file) => fs.existsSync(file));
    if (!solution) return [`${first} has no solution.sh, so its answer is unknown`];
    const scaffolded = path.join(root, 'scaffolded');
    fs.mkdirSync(scaffolded);
    const made = run('bash', [repository.join('evals-cost', first, 'scaffold.sh')], scaffolded);
    if (made.status !== 0) return [`${first} scaffold.sh did not run (${failure(made)})`];
    const before = run('git', ['rev-parse', 'HEAD'], scaffolded);
    if (before.status !== 0) return [`${first} scaffold.sh left no git commit`];
    const solved = path.join(root, 'solved');
    fs.cpSync(scaffolded, solved, { recursive: true });
    const applied = run('bash', [solution], solved);
    if (applied.status !== 0) return [`${first} solution.sh did not run (${failure(applied)})`];
    const answer = answerOf(solved, before.stdout.trim());
    return leaksOf(scaffolded, answer).map(({ line, place }) => `${first} scaffold leaks "${line}" in ${place}`);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

export function checkScaffoldLeak(report, repository) {
  const names = repository.listedFiles((entry) => SCAFFOLD.test(entry)).map((file) => SCAFFOLD.exec(repository.relative(file))[1]);
  const groups = new Map();
  for (const name of names) {
    const key = repository.text(repository.join('evals-cost', name, 'scaffold.sh'));
    groups.set(key, [...(groups.get(key) ?? []), name].sort((a, b) => a.length - b.length || a.localeCompare(b)));
  }
  const problems = [...groups.values()].flatMap((cases) => inspect(repository, cases));
  assertNoProblems(report, problems, groups.size, 'scaffold leak', 'no scaffold holds a line of 20 or more characters that its solution.sh adds, in a file or in git history');
}
