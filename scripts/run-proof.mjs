import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { scratchDirectory } from './lib/scratch.mjs';
import { quoteWord } from './lib/shell-quote.mjs';

const USAGE = 'usage: bossy run-proof [--log] [--head] [--timeout <seconds>] -- <command words...>\n';
const DEFAULT_TIMEOUT_SECONDS = 60;
const TIMEOUT_EXIT_CODE = 124;
const MAX_RELEVANT_LINES = 40;
const FALLBACK_LINES = 20;
const CONTEXT_LINES = 2;
const MAX_BUFFER_BYTES = 8 * 1024 * 1024;
const IS_WINDOWS = process.platform === 'win32';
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

function parseArguments(argv) {
  const separator = argv.indexOf('--');
  const options = separator === -1 ? argv : argv.slice(0, separator);
  const words = separator === -1 ? [] : argv.slice(separator + 1);
  const command = words.length === 1 ? words[0] : words.map((word) => quoteWord(word, IS_WINDOWS)).join(' ');
  const { values } = parseArgs({ args: options, options: { log: { type: 'boolean' }, head: { type: 'boolean' }, timeout: { type: 'string' } } });
  const timeoutSeconds = values.timeout === undefined ? DEFAULT_TIMEOUT_SECONDS : Number(values.timeout);
  if (!(timeoutSeconds > 0)) throw new Error(`--timeout must be a positive number of seconds, got '${values.timeout}'`);
  if (command.trim() === '') throw new Error('no command after --');
  return { command, timeoutSeconds, isLogAlways: values.log === true, isHead: values.head === true };
}

const signalExitCode = (signal) => 128 + os.constants.signals[signal];

function killTree(child) {
  if (IS_WINDOWS) {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    return;
  }
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
}

function tailBuffer() {
  const chunks = [];
  let keptBytes = 0;
  let totalBytes = 0;
  const push = (chunk) => {
    chunks.push(chunk);
    keptBytes += chunk.length;
    totalBytes += chunk.length;
    while (keptBytes - chunks[0].length >= MAX_BUFFER_BYTES) keptBytes -= chunks.shift().length;
  };
  const text = () => {
    const kept = Buffer.concat(chunks).subarray(-MAX_BUFFER_BYTES);
    const note = totalBytes > kept.length ? `[run-proof kept the last ${kept.length} of ${totalBytes} bytes]\n` : '';
    return note + kept.toString('utf8');
  };
  return { push, text };
}

function runCommand({ command, timeoutSeconds }) {
  return new Promise((resolve) => {
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
      process.once(signal, () => {
        killTree(child);
        process.exit(signalExitCode(signal));
      });
    }
    const child = spawn(command, { shell: true, detached: !IS_WINDOWS, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const output = tailBuffer();
    let isTimedOut = false;
    let code;
    const timer = setTimeout(() => {
      isTimedOut = true;
      killTree(child);
    }, timeoutSeconds * 1000);
    child.stdout.on('data', output.push);
    child.stderr.on('data', output.push);
    child.on('exit', (exitCode, signal) => {
      clearTimeout(timer);
      code = exitCode ?? signalExitCode(signal);
      killTree(child);
    });
    child.on('close', () => {
      resolve({ output: output.text().replace(ANSI, ''), code, isTimedOut });
    });
  });
}

function summarize(output) {
  const lines = output.split(/\r?\n/).map((line) => line.trim());
  for (const summarizer of SUMMARIES) {
    const summary = summarizer(lines);
    if (summary !== undefined) return summary;
  }
  return lines.findLast((line) => line !== '') ?? 'no output';
}

const nearby = (index) => Array.from({ length: 2 * CONTEXT_LINES + 1 }, (_, offset) => index - CONTEXT_LINES + offset);

function relevantLines(output) {
  const lines = output.split(/\r?\n/).filter((line) => line.trim() !== '');
  const hits = lines.flatMap((line, index) => (RELEVANT.test(line) ? [index] : []));
  if (hits.length === 0) return lines.slice(-FALLBACK_LINES);
  const shown = new Set(hits.flatMap(nearby));
  return lines.filter((_, index) => shown.has(index)).slice(-MAX_RELEVANT_LINES);
}

function headLines(output) {
  const text = output.replace(/\r?\n$/, '');
  const lines = text === '' ? [] : text.split(/\r?\n/);
  return [...lines.slice(0, MAX_RELEVANT_LINES), `${Math.max(lines.length - MAX_RELEVANT_LINES, 0)} lines left out`];
}

function writeLog(output) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(scratchDirectory(), `proof-${stamp}-${process.pid}.log`);
  fs.writeFileSync(file, output);
  return file;
}

let parsed;
try {
  parsed = parseArguments(process.argv.slice(2));
} catch (error) {
  process.stderr.write(`${error.message}\n${USAGE}`);
  process.exit(2);
}
const started = Date.now();
const { output, code, isTimedOut } = await runCommand(parsed);
const seconds = ((Date.now() - started) / 1000).toFixed(1);
if (code === 0 && !isTimedOut) {
  const shown = parsed.isHead ? headLines(output) : [`PASS ${seconds}s ${summarize(output)}`];
  console.log([...shown, ...(parsed.isLogAlways ? [`log: ${writeLog(output)}`] : [])].join('\n'));
  process.exit(0);
}
const headline = isTimedOut ? `TIMEOUT ${seconds}s` : `FAIL ${seconds}s exit ${code}`;
console.log([headline, ...relevantLines(output), `log: ${writeLog(output)}`].join('\n'));
process.exit(isTimedOut ? TIMEOUT_EXIT_CODE : code);
