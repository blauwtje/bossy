import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { gitText } from '#git';

const USAGE = 'usage: node scripts/run-proof.mjs [--timeout <seconds>] -- <command words...>\n';
const DEFAULT_TIMEOUT_SECONDS = 60;
const TIMEOUT_EXIT_CODE = 124;
const MAX_RELEVANT_LINES = 40;
const FALLBACK_LINES = 20;
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
const RELEVANT = /fail|error|not ok|assert|expected|received|panicked|✖|✗|×|✘/i;

const lastLineMatching = (lines, pattern) => lines.findLast((line) => pattern.test(line));
const countLines = (lines, pattern) => lines.filter((line) => pattern.test(line)).length;
const count = (lines, name) => lastLineMatching(lines, new RegExp(`^(?:ℹ|#) ${name} \\d+$`))?.split(' ').at(-1);

const SUMMARIES = [
  (lines) => {
    const [tests, pass, fail] = ['tests', 'pass', 'fail'].map((name) => count(lines, name));
    return tests === undefined ? undefined : `tests ${tests}, pass ${pass}, fail ${fail}`;
  },
  (lines) => lastLineMatching(lines, /^Tests\s+\d+ passed/)?.replace(/\s+/g, ' '),
  (lines) => lastLineMatching(lines, /^Tests:\s/)?.replace(/\s+/g, ' '),
  (lines) => {
    const passed = lastLineMatching(lines, /^\d+ passed( \(.*\))?$/)?.match(/^(\d+ passed)( \(.*\))?$/);
    if (!passed) return undefined;
    const extras = ['flaky', 'skipped'].map((word) => lastLineMatching(lines, new RegExp(`^\\d+ ${word}$`))).filter(Boolean);
    return `${[passed[1], ...extras].join(', ')}${passed[2] ?? ''}`;
  },
  (lines) => {
    const ok = countLines(lines, /^ok\s+\S+\t(?:[\d.]+s|\(cached\))/);
    const untested = countLines(lines, /^\?\s+\S+\s+\[no test files\]$/);
    return ok + untested === 0 ? undefined : `go: ${[ok > 0 && `${ok} ok`, untested > 0 && `${untested} no test files`].filter(Boolean).join(', ')}`;
  },
  (lines) => lastLineMatching(lines, /^test result: ok\. \d+ passed/),
  (lines) => lastLineMatching(lines, /^=+ .*\d+ passed.* in [\d.]+s.* =+$/)?.replace(/^=+ | =+$/g, '')
];

const shellQuote = (word) => `'${word.replaceAll("'", "'\\''")}'`;

function parseArguments(argv) {
  const separator = argv.indexOf('--');
  const options = separator === -1 ? argv : argv.slice(0, separator);
  const words = separator === -1 ? [] : argv.slice(separator + 1);
  const command = words.length === 1 ? words[0] : words.map(shellQuote).join(' ');
  const flag = options.indexOf('--timeout');
  const timeoutSeconds = flag === -1 ? DEFAULT_TIMEOUT_SECONDS : Number(options[flag + 1]);
  if (command.trim() === '' || !(timeoutSeconds > 0)) return null;
  return { command, timeoutSeconds };
}

function scratchDirectory() {
  const cwd = process.cwd();
  let top;
  try {
    top = gitText(cwd, ['rev-parse', '--show-toplevel']);
  } catch {
    top = cwd;
  }
  const hash = crypto.createHash('sha1').update(top).digest('hex').slice(0, 8);
  const directory = path.join(os.tmpdir(), 'bossy', `${path.basename(top)}-${hash}`);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  return directory;
}

const signalExitCode = (signal) => 128 + os.constants.signals[signal];

function killGroup(child) {
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
}

function runCommand({ command, timeoutSeconds }) {
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    let isTimedOut = false;
    let code;
    const timer = setTimeout(() => {
      isTimedOut = true;
      killGroup(child);
    }, timeoutSeconds * 1000);
    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.stderr.on('data', (chunk) => chunks.push(chunk));
    child.on('exit', (exitCode, signal) => {
      clearTimeout(timer);
      code = exitCode ?? signalExitCode(signal);
      killGroup(child);
    });
    for (const signal of ['SIGINT', 'SIGTERM']) {
      process.once(signal, () => {
        killGroup(child);
        process.exit(signalExitCode(signal));
      });
    }
    child.on('close', () => {
      resolve({ output: Buffer.concat(chunks).toString('utf8').replace(ANSI, ''), code, isTimedOut });
    });
  });
}

function summarize(output) {
  const lines = output.split('\n').map((line) => line.trim());
  for (const summarizer of SUMMARIES) {
    const summary = summarizer(lines);
    if (summary !== undefined) return summary;
  }
  return lines.findLast((line) => line !== '') ?? 'no output';
}

function relevantLines(output) {
  const lines = output.split('\n').filter((line) => line.trim() !== '');
  const relevant = lines.filter((line) => RELEVANT.test(line));
  return relevant.length > 0 ? relevant.slice(-MAX_RELEVANT_LINES) : lines.slice(-FALLBACK_LINES);
}

function writeLog(output) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(scratchDirectory(), `proof-${stamp}.log`);
  fs.writeFileSync(file, output);
  return file;
}

const parsed = parseArguments(process.argv.slice(2));
if (parsed === null) {
  process.stderr.write(USAGE);
  process.exit(2);
}
const started = Date.now();
const { output, code, isTimedOut } = await runCommand(parsed);
const seconds = ((Date.now() - started) / 1000).toFixed(1);
if (code === 0 && !isTimedOut) {
  console.log(`PASS ${seconds}s ${summarize(output)}`);
  process.exit(0);
}
const headline = isTimedOut ? `TIMEOUT ${seconds}s` : `FAIL ${seconds}s exit ${code}`;
console.log([headline, ...relevantLines(output), `log: ${writeLog(output)}`].join('\n'));
process.exit(isTimedOut ? TIMEOUT_EXIT_CODE : code);
