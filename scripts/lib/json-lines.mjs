import fs from 'node:fs';

function entryOf(line) {
  try {
    const entry = JSON.parse(line);
    return entry !== null && typeof entry === 'object' ? [entry] : [];
  } catch {
    return [];
  }
}

export const readJsonLines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').flatMap(entryOf) : []);
