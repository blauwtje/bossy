import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { gitText } from '#git';

export function scratchDirectory() {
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
