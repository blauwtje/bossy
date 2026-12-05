import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const core = path.join(root, 'rules', 'core.md');
const installed = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'rules', 'exo-core.md');

function section(label, file) {
  return `${label}, from ${file}:\n${fs.readFileSync(file, 'utf8')}`;
}

function isCurrent() {
  try {
    return fs.readFileSync(installed, 'utf8') === fs.readFileSync(core, 'utf8');
  } catch {
    return false;
  }
}

function setup() {
  fs.mkdirSync(path.dirname(installed), { recursive: true });
  const tmp = `${installed}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, fs.readFileSync(core));
  fs.renameSync(tmp, installed);
  process.stdout.write(`${installed} copied\n`);
}

if (process.argv[2] === 'setup') {
  setup();
} else {
  const base = path.join(root, 'BASE.md');
  const code = path.join(root, 'CODE.md');
  let out = section('exo core rules', core) + section('exo rules', base) + section('exo code rules', code);
  if (!isCurrent()) out += 'exo core rules are not installed or out of date: run /exo:setup\n';
  process.stdout.write(out);
}
