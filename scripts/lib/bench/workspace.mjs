import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { gitResult } from '#git';

const HIDDEN_TESTS = fileURLToPath(new URL('../../hidden-tests.mjs', import.meta.url));
const HIDDEN_COUNT = /^hidden (\d+)\/(\d+)$/m;

function tmpRoots() {
  return new Set([os.tmpdir(), '/tmp'].filter((dir) => fs.existsSync(dir)).map((dir) => fs.realpathSync(dir)));
}

function openAll(dir) {
  fs.chmodSync(dir, 0o700);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.isSymbolicLink()) openAll(path.join(dir, entry.name));
  }
}

export function removeKeptDirs(tracePaths) {
  const roots = tmpRoots();
  for (const tracePath of tracePaths) {
    const dir = path.dirname(path.dirname(tracePath));
    if (!path.basename(dir).startsWith('e-') || !fs.existsSync(dir)) continue;
    const real = fs.realpathSync(dir);
    if (!fs.lstatSync(real).isDirectory() || !roots.has(path.dirname(real))) continue;
    openAll(real);
    fs.rmSync(real, { recursive: true, force: true });
  }
}

function openWorkspace(tracePath) {
  const sealed = path.join(path.dirname(path.dirname(tracePath)), 'sealed');
  if (!fs.existsSync(sealed)) return null;
  openAll(sealed);
  return path.join(sealed, 'home', 'cwd');
}

export function withHiddenResult(usage, caseDir, tracePath) {
  if (!fs.existsSync(path.join(caseDir, 'hidden'))) return usage;
  const workspace = tracePath ? openWorkspace(tracePath) : null;
  if (workspace === null || !fs.existsSync(workspace)) return { ...usage, passed: false, note: usage.note ?? 'hidden tests not run: no workspace' };
  const ran = spawnSync(process.execPath, [HIDDEN_TESTS, 'run', caseDir, workspace], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const count = HIDDEN_COUNT.exec(ran.stdout ?? '');
  if (!count) return { ...usage, passed: false, note: usage.note ?? `hidden tests not run: no test count (exit ${ran.status ?? ran.signal})` };
  return { ...usage, passed: usage.passed === true && count[1] === count[2], hidden: `${count[1]}/${count[2]}` };
}

function workspaceDiff(tracePath, ...format) {
  const workspace = openWorkspace(tracePath);
  if (workspace === null) return null;
  const git = (...args) => gitResult(workspace, args);
  const scaffold = git('rev-list', '--max-parents=0', 'HEAD');
  if (scaffold.status !== 0) return null;
  git('add', '-A');
  return git('diff', '--cached', ...format, scaffold.stdout.trim().split('\n')[0]).stdout;
}

export function changedLines(tracePath) {
  const numstat = tracePath ? workspaceDiff(tracePath, '--numstat') : null;
  if (numstat === null) return { linesAdded: null, linesRemoved: null };
  const rows = numstat.split('\n').filter(Boolean).map((line) => line.split('\t'));
  const total = (column) => rows.reduce((count, cells) => count + (Number(cells[column]) || 0), 0);
  return { linesAdded: total(0), linesRemoved: total(1) };
}

export function copyTraces(usedTraces, tracesDir, onlyFailed) {
  if (onlyFailed && usedTraces.every((used) => used.passed)) return;
  fs.mkdirSync(tracesDir, { recursive: true });
  const counts = {};
  for (const { name, tracePath, passed } of usedTraces) {
    counts[name] = (counts[name] ?? 0) + 1;
    if (onlyFailed && passed) continue;
    const stem = path.join(tracesDir, `${name}-${counts[name]}`);
    if (fs.existsSync(tracePath)) fs.copyFileSync(tracePath, `${stem}.jsonl`);
    const diff = workspaceDiff(tracePath);
    if (diff !== null) fs.writeFileSync(`${stem}.diff`, diff);
  }
  console.log(`kept ${onlyFailed ? 'failed-run ' : ''}traces and workspace diffs in ${tracesDir}`);
}
