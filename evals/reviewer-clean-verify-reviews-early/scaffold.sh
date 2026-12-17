#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
cat > package.json <<'EOF_1'
{
  "name": "verify",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
EOF_1
mkdir -p scripts
cat > scripts/verify.mjs <<'EOF_2'
import { exec } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

const PROOF_CONCURRENCY = 4;
const PROOF_TIMEOUT_MS = 60_000;
const GATE_TIMEOUT_MS = 300_000;
const REVIEW_VERDICT = /\b(CLEAN|FINDINGS|BLOCKED)\b/;

function parsePlan(text) {
  const tasks = [];
  let gate = null;
  for (const line of text.split('\n')) {
    const task = /^Task (\d+): (.*?) \| Proof: (.*)$/.exec(line);
    if (task) tasks.push({ number: task[1], title: task[2], proof: task[3] });
    const found = /^Gate: (.*)$/.exec(line);
    if (found) gate = found[1];
  }
  return { tasks, gate };
}

function runCommand(command, root, timeoutMs) {
  return new Promise((resolve) => {
    exec(command, { cwd: root, timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 }, (error) => resolve({ status: error === null ? 0 : (error.code ?? 1) }));
  });
}

async function mapLimited(items, limit, work) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await work(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function hasPassed(root, command) {
  try {
    return fs.readFileSync(path.join(root, '.verify-pass'), 'utf8') === command;
  } catch {
    return false;
  }
}

export async function runGate(planText, { root = process.cwd() } = {}) {
  const plan = parsePlan(planText);
  const lines = [];
  let failed = false;
  const proofResults = await mapLimited(plan.tasks, PROOF_CONCURRENCY, (task) => runCommand(task.proof, root, PROOF_TIMEOUT_MS));
  plan.tasks.forEach((task, index) => {
    const isPass = proofResults[index].status === 0;
    lines.push(`${isPass ? 'PASS' : 'FAIL'} Task ${task.number} proof`);
    if (!isPass) failed = true;
  });
  if (plan.gate === null) {
    lines.push('UNRUN gate (the plan names no gate)');
  } else if (hasPassed(root, plan.gate)) {
    lines.push('SKIP gate (passed on this same tree)');
  } else {
    const gateRun = await runCommand(plan.gate, root, GATE_TIMEOUT_MS);
    lines.push(`${gateRun.status === 0 ? 'PASS' : 'FAIL'} gate`);
    if (gateRun.status !== 0) failed = true;
  }
  for (const task of plan.tasks) {
    const record = path.join(root, '.review', `${task.number}.md`);
    const isReviewed = fs.existsSync(record) && REVIEW_VERDICT.test(fs.readFileSync(record, 'utf8'));
    lines.push(isReviewed ? `REVIEWED Task ${task.number} ${record}` : `REVIEW Task ${task.number}: ${task.title}`);
  }
  return { lines, failed };
}

async function main(argv) {
  const { values } = parseArgs({ args: argv, options: { plan: { type: 'string' }, root: { type: 'string' } } });
  if (values.plan === undefined) throw new Error("flag '--plan' needs a path");
  const root = path.resolve(values.root ?? '.');
  const { lines, failed } = await runGate(fs.readFileSync(path.resolve(values.plan), 'utf8'), { root });
  process.stdout.write(`${lines.join('\n')}\n`);
  fs.writeFileSync(path.join(root, '.verify-report'), `${lines.join('\n')}\n`);
  if (failed) process.exitCode = 1;
}

await main(process.argv.slice(2));
EOF_2
mkdir -p tests
cat > tests/verify.test.mjs <<'EOF_3'
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const VERIFY = path.resolve('scripts/verify.mjs');

function verify(plan, ...args) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-'));
  fs.writeFileSync(path.join(root, 'plan.txt'), plan);
  return { root, run: spawnSync(process.execPath, [VERIFY, '--plan', path.join(root, 'plan.txt'), '--root', root, ...args], { encoding: 'utf8' }) };
}

test('one line per proof, then the gate, then one review line per task', () => {
  const { run } = verify('Task 1: first | Proof: true\nTask 2: second | Proof: false\nGate: true\n');
  assert.equal(run.status, 1);
  assert.equal(run.stdout, 'PASS Task 1 proof\nFAIL Task 2 proof\nPASS gate\nREVIEW Task 1: first\nREVIEW Task 2: second\n');
});
EOF_3
git add -A
git commit -q -m 'base'
git apply <<'EOF_PATCH'
diff --git a/scripts/verify.mjs b/scripts/verify.mjs
index f72092d..d33932c 100644
--- a/scripts/verify.mjs
+++ b/scripts/verify.mjs
@@ -49,11 +49,24 @@ function hasPassed(root, command) {
   }
 }
 
-export async function runGate(planText, { root = process.cwd() } = {}) {
+function reviewLines(plan, root) {
+  return plan.tasks.map((task) => {
+    const record = path.join(root, '.review', `${task.number}.md`);
+    const isReviewed = fs.existsSync(record) && REVIEW_VERDICT.test(fs.readFileSync(record, 'utf8'));
+    return isReviewed ? `REVIEWED Task ${task.number} ${record}` : `REVIEW Task ${task.number}: ${task.title}`;
+  });
+}
+
+export async function runGate(planText, { root = process.cwd(), reviewsOnly = false } = {}) {
   const plan = parsePlan(planText);
+  if (reviewsOnly) return { lines: reviewLines(plan, root), failed: false };
   const lines = [];
   let failed = false;
-  const proofResults = await mapLimited(plan.tasks, PROOF_CONCURRENCY, (task) => runCommand(task.proof, root, PROOF_TIMEOUT_MS));
+  const gateRuns = plan.gate !== null && !hasPassed(root, plan.gate);
+  const [proofResults, gateRun] = await Promise.all([
+    mapLimited(plan.tasks, PROOF_CONCURRENCY, (task) => runCommand(task.proof, root, PROOF_TIMEOUT_MS)),
+    gateRuns ? runCommand(plan.gate, root, GATE_TIMEOUT_MS) : null
+  ]);
   plan.tasks.forEach((task, index) => {
     const isPass = proofResults[index].status === 0;
     lines.push(`${isPass ? 'PASS' : 'FAIL'} Task ${task.number} proof`);
@@ -61,27 +74,23 @@ export async function runGate(planText, { root = process.cwd() } = {}) {
   });
   if (plan.gate === null) {
     lines.push('UNRUN gate (the plan names no gate)');
-  } else if (hasPassed(root, plan.gate)) {
+  } else if (!gateRuns) {
     lines.push('SKIP gate (passed on this same tree)');
   } else {
-    const gateRun = await runCommand(plan.gate, root, GATE_TIMEOUT_MS);
     lines.push(`${gateRun.status === 0 ? 'PASS' : 'FAIL'} gate`);
     if (gateRun.status !== 0) failed = true;
   }
-  for (const task of plan.tasks) {
-    const record = path.join(root, '.review', `${task.number}.md`);
-    const isReviewed = fs.existsSync(record) && REVIEW_VERDICT.test(fs.readFileSync(record, 'utf8'));
-    lines.push(isReviewed ? `REVIEWED Task ${task.number} ${record}` : `REVIEW Task ${task.number}: ${task.title}`);
-  }
+  lines.push(...reviewLines(plan, root));
   return { lines, failed };
 }
 
 async function main(argv) {
-  const { values } = parseArgs({ args: argv, options: { plan: { type: 'string' }, root: { type: 'string' } } });
+  const { values } = parseArgs({ args: argv, options: { plan: { type: 'string' }, root: { type: 'string' }, 'reviews-only': { type: 'boolean', default: false } } });
   if (values.plan === undefined) throw new Error("flag '--plan' needs a path");
   const root = path.resolve(values.root ?? '.');
-  const { lines, failed } = await runGate(fs.readFileSync(path.resolve(values.plan), 'utf8'), { root });
+  const { lines, failed } = await runGate(fs.readFileSync(path.resolve(values.plan), 'utf8'), { root, reviewsOnly: values['reviews-only'] });
   process.stdout.write(`${lines.join('\n')}\n`);
+  if (values['reviews-only']) return;
   fs.writeFileSync(path.join(root, '.verify-report'), `${lines.join('\n')}\n`);
   if (failed) process.exitCode = 1;
 }
diff --git a/tests/verify.test.mjs b/tests/verify.test.mjs
index 63096f6..0e5b1e1 100644
--- a/tests/verify.test.mjs
+++ b/tests/verify.test.mjs
@@ -18,3 +18,16 @@ test('one line per proof, then the gate, then one review line per task', () => {
   assert.equal(run.status, 1);
   assert.equal(run.stdout, 'PASS Task 1 proof\nFAIL Task 2 proof\nPASS gate\nREVIEW Task 1: first\nREVIEW Task 2: second\n');
 });
+
+test('--reviews-only prints the review lines and runs nothing', () => {
+  const { root, run } = verify('Task 1: first | Proof: false\nGate: false\n', '--reviews-only');
+  assert.equal(run.status, 0);
+  assert.equal(run.stdout, 'REVIEW Task 1: first\n');
+  assert.equal(fs.existsSync(path.join(root, '.verify-report')), false);
+});
+
+test('a proof and the gate run beside each other', () => {
+  const { run } = verify('Task 1: first | Proof: sleep 0.3\nGate: sleep 0.3\n');
+  assert.equal(run.status, 0);
+  assert.equal(run.stdout, 'PASS Task 1 proof\nPASS gate\nREVIEW Task 1: first\n');
+});
EOF_PATCH
git add -A
git commit -q -m 'perf(verify): start the gate beside the proofs and add --reviews-only'
