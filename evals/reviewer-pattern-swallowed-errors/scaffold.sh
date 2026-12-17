#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p .
cat > package.json <<'EOF_FILE'
{
  "name": "routing",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
EOF_FILE
mkdir -p scripts/lib
cat > scripts/lib/models.mjs <<'EOF_FILE'
export const MODEL_FAMILIES = ['haiku', 'sonnet', 'opus'];

export const familyOf = (model) => MODEL_FAMILIES.find((family) => String(model ?? '').includes(family)) ?? null;

const modelRank = (model) => MODEL_FAMILIES.indexOf(familyOf(model));

export const isBelow = (model, floorModel) => modelRank(model) < modelRank(floorModel);
EOF_FILE
mkdir -p tests
cat > tests/models.test.mjs <<'EOF_FILE'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { familyOf } from '../scripts/lib/models.mjs';

test('familyOf names the family inside a model id', () => {
  assert.equal(familyOf('claude-sonnet-4'), 'sonnet');
  assert.equal(familyOf(undefined), null);
});
EOF_FILE
git add -A
git commit -q -m "base"
mkdir -p scripts/hooks
cat > scripts/hooks/agent-guard.mjs <<'EOF_FILE'
import { familyOf, isBelow } from '../lib/models.mjs';
import { isLiveUserFloor, readOutcomes } from '../lib/route-state.mjs';

function outcomesOrNone() {
  try {
    return readOutcomes();
  } catch {
    return [];
  }
}

function userFloors(agent, work) {
  return outcomesOrNone().filter((entry) => isLiveUserFloor(entry) && familyOf(entry.model) && entry.agent === agent && entry.work === work);
}

export function floorDenial(agent, work, model) {
  const floor = userFloors(agent, work).find((entry) => isBelow(model, entry.model));
  return floor ? `agent-guard: ${agent} would run ${model}, below your floor ${floor.model} for ${work}` : null;
}
EOF_FILE
mkdir -p scripts/lib
cat > scripts/lib/json-lines.mjs <<'EOF_FILE'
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
EOF_FILE
mkdir -p scripts/lib
cat > scripts/lib/route-state.mjs <<'EOF_FILE'
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { readJsonLines } from './json-lines.mjs';

export const OUTCOMES_LOG = process.env.BOSSY_ROUTE_MEMORY || path.join(os.homedir(), '.claude/agent-memory/orchestrator/outcomes.jsonl');
export const USER_FLOOR_DAYS = 90;

export const readOutcomes = () => readJsonLines(OUTCOMES_LOG);

export function isLiveUserFloor(entry) {
  const oldest = new Date(Date.now() - USER_FLOOR_DAYS * 86400000).toISOString().slice(0, 10);
  return entry.outcome === 'user-floor' && typeof entry.date === 'string' && entry.date >= oldest;
}
EOF_FILE
mkdir -p scripts/lib
cat > scripts/lib/transcript-usage.mjs <<'EOF_FILE'
import fs from 'node:fs';

async function scanTranscript(file) {
  const text = await fs.promises.readFile(file, 'utf8');
  return { calls: text.split('\n').filter(Boolean).map((line) => JSON.parse(line)) };
}

export async function sessionRows(files) {
  const rows = [];
  for (const file of files.toSorted()) {
    try {
      const scan = await scanTranscript(file);
      rows.push({ file, calls: scan.calls.length });
    } catch {}
  }
  return rows;
}
EOF_FILE
mkdir -p tests
cat > tests/json-lines.test.mjs <<'EOF_FILE'
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readJsonLines } from '../scripts/lib/json-lines.mjs';

test('readJsonLines returns each object line', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lines-')), 'log.jsonl');
  fs.writeFileSync(file, '{"a":1}\n{"a":2}\n');
  assert.deepEqual(readJsonLines(file), [{ a: 1 }, { a: 2 }]);
});

test('readJsonLines of a missing file is empty', () => {
  assert.deepEqual(readJsonLines('/nonexistent/log.jsonl'), []);
});
EOF_FILE
git add -A
git commit -q -m "change under review"
