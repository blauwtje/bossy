import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { gitResult } from '#git';
import { isFile, posixRelative } from '../lib/repository.mjs';
import { prefixErrors } from '../lib/report.mjs';
import { PLUGIN_FILE } from '../lib/root.mjs';

const NAME = 'plugin validate';

function onPath(command, env) {
  const extensions = process.platform === 'win32' ? (env.PATHEXT ?? '.EXE;.CMD;.BAT').split(';') : [''];
  const folders = (env.PATH ?? '').split(path.delimiter).filter((folder) => folder !== '');
  return folders.some((folder) => extensions.some((extension) => isFile(path.join(folder, `${command}${extension}`))));
}

function findings(result, root) {
  const found = [];
  for (const entry of [result.manifest, ...(result.contents ?? [])]) {
    if (!entry) continue;
    const file = posixRelative(root, entry.file ?? root) || '.';
    const items = [...(entry.errors ?? []), ...(entry.warnings ?? [])];
    const messages = items.map((item) => (typeof item === 'string' ? item : (item.message ?? JSON.stringify(item))));
    found.push(...prefixErrors(file, messages).map((detail) => ({ file, detail })));
  }
  return found;
}

function isGitIgnored(root, file) {
  return gitResult(root, ['check-ignore', '-q', '--', file]).status === 0;
}

function spawnValidate(env, root) {
  const args = ['plugin', 'validate', '--strict', '--json'];
  const options = { encoding: 'utf8', env };
  if (process.platform !== 'win32') return spawnSync('claude', [...args, root], options);
  return spawnSync(`claude ${args.join(' ')} "${root}"`, { ...options, shell: true });
}

function validateRun(env, root) {
  const run = spawnValidate(env, root);
  if (run.error || ![0, 1].includes(run.status)) {
    return { unrun: `claude plugin validate did not run: ${run.error?.message ?? `exit ${run.status}`}` };
  }
  try {
    return { status: run.status, result: JSON.parse(run.stdout) };
  } catch {
    return { unrun: `claude plugin validate printed no JSON (exit ${run.status})` };
  }
}

export function checkPluginValidate(report, repository, { env = process.env } = {}) {
  if (!fs.existsSync(repository.join(PLUGIN_FILE))) {
    report.result('UNRUN', NAME, `the repository root carries no ${PLUGIN_FILE}`);
    return;
  }
  if (!onPath('claude', env)) {
    report.result('UNRUN', NAME, 'claude is not on PATH');
    return;
  }
  const run = validateRun(env, repository.root);
  if (run.unrun) {
    report.result('UNRUN', NAME, run.unrun);
    return;
  }
  if (run.status === 0) {
    report.result('PASS', NAME, 'claude plugin validate --strict finds no error or warning');
    return;
  }
  const found = findings(run.result, repository.root);
  const tracked = found.filter((finding) => !isGitIgnored(repository.root, finding.file));
  if (found.length > 0 && tracked.length === 0) {
    report.result('PASS', NAME, 'every finding is in a git-ignored file');
    return;
  }
  const details = tracked.map((finding) => finding.detail);
  for (const detail of details.length > 0 ? details : ['claude plugin validate exits 1 without a listed finding']) {
    report.result('FAIL', NAME, detail);
  }
}
