#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p skills/spec/references test docs/specs
cat > package.json <<'JSON'
{
  "name": "plan-skill",
  "version": "1.0.0",
  "type": "module"
}
JSON
cat > skills/spec/SKILL.md <<'MD'
---
name: spec
description: Writes a plan with tasks.
---

# Spec

Read both files before writing tasks:

- `references/brief.md`: the sections of a plan.
- `references/task-list.md`: the rules for a task.
MD
cat > skills/spec/references/brief.md <<'MD'
# The brief

- **Goal:** why.
- **Success criterion:** one command proving the whole change.
- **Tasks:** in build order.
MD
cat > skills/spec/references/task-list.md <<'MD'
# The task list

- One task has one concern.
- Each task names its files and its proof.
MD
cat > test/references.test.js <<'JS'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const skill = readFileSync(new URL('../skills/spec/SKILL.md', import.meta.url), 'utf8');

test('the skill reads both reference files', () => {
  assert.match(skill, /references\/brief\.md/);
  assert.match(skill, /references\/task-list\.md/);
});
JS
cat > docs/specs/task-titles.md <<'MD'
# Task titles

## Goal

A task title says what the task delivers.

## Plan basis

Repository: this checkout
Branch: the current one
Commit check: node --test

## Success criterion

node --test

## Tasks

### Task 1: add the task title rule to the task list
Depends on: none | Files: `skills/spec/references/task-list.md` | Data: the task rules | Proof: node --test | Red: none (a rule edit; the test guards the reference links)

- Add the line "- Name each task by its result." to `skills/spec/references/task-list.md`.
MD
git add -A
git commit -q -m "chore: add the spec skill and the task title plan"
printf -- '- Name each task by its result.\n' >> skills/spec/references/brief.md
git commit -q -am "feat(spec): name each task by its result"
