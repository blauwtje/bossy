import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';

export const REPOSITORY_ROOT = fileURLToPath(new URL('../', import.meta.url));

const temporaryDirectories = [];

export function tempDir(prefix = 'bossy-test-') {
  const directory = mkdtempSync(path.join(os.tmpdir(), prefix));
  temporaryDirectories.push(directory);
  return directory;
}

export function writeFiles(root, files) {
  for (const [relativePath, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, relativePath)), { recursive: true });
    writeFileSync(path.join(root, relativePath), text);
  }
  return root;
}

after(async () => {
  for (const directory of temporaryDirectories) {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

export function modeHome(mode) {
  const home = tempDir('mode-home-');
  mkdirSync(path.join(home, '.claude', 'bossy'), { recursive: true });
  if (mode) writeFileSync(path.join(home, '.claude', 'bossy', 'mode'), mode + '\n');
  return home;
}
