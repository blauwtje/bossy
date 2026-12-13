#!/usr/bin/env bash
set -euo pipefail
cat > src/importer.js <<'JS'
export function importRows(text) {
  const [headerLine, ...lines] = text.trim().split('\n');
  const headers = headerLine.split(',');
  return lines
    .map((line) => {
      const cells = line.split(',');
      return Object.fromEntries(headers.map((name, i) => [name, cells[i] ?? '']));
    })
    .filter((row) => row.id.trim() !== '');
}
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "fix(importer): skip rows with an empty id"
