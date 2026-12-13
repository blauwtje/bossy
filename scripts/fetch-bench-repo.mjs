import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';

const URL = 'https://github.com/fastapi/full-stack-fastapi-template.git';
const SHA = 'cd83fc10ca20393e9ee50e3005e170c6929e047e';
const NAME = `full-stack-fastapi-template-${SHA.slice(0, 7)}.tar.gz`;
const MAX_BYTES = 1024 * 1024;
const TRIMMED = ['*.png', '*.jpg', '*.jpeg', '*.gif', '*.ico', '*.webp', '*.svg', '*.lock', '*.lockb', 'package-lock.json'];

function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'buffer', maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr.toString()}`);
  return result.stdout;
}

const outDir = path.join(ROOT, 'evals-cost', 'repos');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-repo-'));
try {
  git(work, 'init', '-q');
  git(work, 'fetch', '-q', '--depth', '1', URL, SHA);
  git(work, 'checkout', '-q', 'FETCH_HEAD');
  const head = git(work, 'rev-parse', 'HEAD').toString().trim();
  if (head !== SHA) throw new Error(`fetched ${head}, expected ${SHA}`);
  const archive = git(work, 'archive', '--format=tar.gz', 'HEAD', '--', '.', ...TRIMMED.map((glob) => `:(exclude,glob)**/${glob}`));
  const digest = crypto.createHash('sha256').update(archive).digest('hex');
  if (archive.length > MAX_BYTES) throw new Error(`${NAME} is ${archive.length} bytes, over ${MAX_BYTES}`);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, NAME), archive);
  fs.writeFileSync(path.join(outDir, `${NAME}.sha256`), `${digest}  ${NAME}\n`);
  process.stdout.write(`${NAME} ${archive.length} bytes sha256 ${digest}\n`);
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
