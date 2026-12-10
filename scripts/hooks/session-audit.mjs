import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { runHook } from '../lib/hook-io.mjs';
import { AUDIT_STAMP, auditSession } from '../lib/session-audit.mjs';

const WORKER_FLAG = '--worker';
const RATE_LIMIT_MS = 6 * 60 * 60 * 1000;
const WORKER_HEAP_FLAGS = ['--max-old-space-size=32', '--max-semi-space-size=1'];

function isRateLimited() {
  const stamp = fs.statSync(AUDIT_STAMP, { throwIfNoEntry: false });
  return stamp !== undefined && Date.now() - stamp.mtimeMs < RATE_LIMIT_MS;
}

function startWorker(cwd) {
  fs.mkdirSync(path.dirname(AUDIT_STAMP), { recursive: true });
  fs.writeFileSync(AUDIT_STAMP, '');
  const worker = spawn(process.execPath, [...WORKER_HEAP_FLAGS, import.meta.filename, WORKER_FLAG, cwd], { detached: true, stdio: 'ignore', windowsHide: true });
  worker.on('error', () => {});
  worker.unref();
}

if (process.argv[2] === WORKER_FLAG) {
  await auditSession(process.argv[3]);
} else {
  runHook((event) => {
    if (process.env.BOSSY_AUDIT === '0' || typeof event.cwd !== 'string' || isRateLimited()) return null;
    startWorker(event.cwd);
    return null;
  });
}
