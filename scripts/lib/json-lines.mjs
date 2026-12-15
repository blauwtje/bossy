import fs from 'node:fs';

function textOf(file) {
  if (!fs.existsSync(file)) return '';
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    console.error(`${file} cannot be read and counts as empty: ${error.message}`);
    return '';
  }
}

export function readJsonLines(file) {
  return textOf(file).split('\n').flatMap((line, index) => {
    if (!line) return [];
    try {
      const entry = JSON.parse(line);
      if (entry !== null && typeof entry === 'object') return [entry];
    } catch {}
    console.error(`${file} line ${index + 1} is not a log entry and is skipped`);
    return [];
  });
}
