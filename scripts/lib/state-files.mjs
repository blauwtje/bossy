import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const LOCK_WAIT_MS = 2000;
const STALE_LOCK_MS = 10000;
const LOCK_RETRY_MS = 10;
const SLEEPER = new Int32Array(new SharedArrayBuffer(4));

export function stateDir() {
  const dir = path.join(os.tmpdir(), 'bossy');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export const keyOf = (text) => crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 16);

export const sessionStateFile = (name, sessionId) => path.join(stateDir(), name + '-' + keyOf(sessionId) + '.json');

export function writeAtomic(file, text) {
  const temporary = file + '.' + process.pid + '.' + crypto.randomBytes(4).toString('hex');
  fs.writeFileSync(temporary, text);
  fs.renameSync(temporary, file);
}

function tryLock(lock) {
  try {
    fs.mkdirSync(lock);
    return true;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  try {
    if (Date.now() - fs.statSync(lock).mtimeMs > STALE_LOCK_MS) fs.rmdirSync(lock);
  } catch {}
  return false;
}

export function withLock(file, change) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lock = file + '.lock';
  const deadline = Date.now() + LOCK_WAIT_MS;
  while (!tryLock(lock)) {
    if (Date.now() > deadline) throw new Error('cannot change ' + file + ': ' + lock + ' stays locked');
    Atomics.wait(SLEEPER, 0, 0, LOCK_RETRY_MS);
  }
  try {
    return change();
  } finally {
    fs.rmdirSync(lock);
  }
}

export const appendLine = (file, line) => withLock(file, () => fs.appendFileSync(file, line + '\n'));
