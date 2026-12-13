#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
cat > package.json <<'JSON'
{
  "name": "judgment-direct",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
mkdir -p scripts
cat > scripts/bench.mjs <<'JS'
import fs from 'node:fs';

const [, , file] = process.argv;
const runs = JSON.parse(fs.readFileSync(file, 'utf8'));
const byCase = new Map();
for (const run of runs) {
  const list = byCase.get(run.case) ?? [];
  list.push(run);
  byCase.set(run.case, list);
}
for (const [name, list] of byCase) {
  const passes = list.filter((run) => run.passed).length;
  const cost = list.reduce((sum, run) => sum + run.cost, 0);
  console.log(`${name}\t${passes}/${list.length}\t${cost.toFixed(2)}`);
}
JS
git add -A
git commit -q -m "chore: add the bench script"
