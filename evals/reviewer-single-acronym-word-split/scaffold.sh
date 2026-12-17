#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
cat > package.json <<'EOF_1'
{
  "name": "scope",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
EOF_1
mkdir -p scripts/lib/diff-scope
cat > scripts/lib/diff-scope/file-classes.mjs <<'EOF_2'
const CATEGORY_RULES = [
  ['docs', /\.(?:mdx?|txt|rst|adoc)$|(?:^|\/)LICENSE[^/]*$|(?:^|\/)docs\//],
  ['test', /(?:^|\/)(?:tests?|__tests__|e2e|spec)\/|\.(?:test|spec|e2e)\.[cm]?[jt]sx?$/]
];

const BOUNDARY_RULES = [
  ['auth', /^(?:auth[nz]?|authentication|authorization|login|logout|sessions?|oauth|jwt|tokens?|passwords?|permissions?|rbac|acl)$/],
  ['secrets', /^(?:secrets?|credentials?|env)$/],
  ['stored-format', /^(?:migrations?|schemas?|sql|prisma)$/],
  ['money', /^(?:payments?|billing|stripe|invoices?)$/],
  ['security', /^(?:security|csrf|cors|crypto|sanitize[rs]?)$/],
  ['input', /^(?:inputs?|parsers?|validat(?:e|es|ion|ors?))$/]
];

const WORD_SPLIT = /[^A-Za-z0-9]+|(?<=[a-z0-9])(?=[A-Z])/;

export const categoryOf = (file) => CATEGORY_RULES.find(([, pattern]) => pattern.test(file))?.[0] ?? 'logic';

export function boundariesOf(files) {
  return files
    .filter((file) => file.category !== 'test' && file.category !== 'docs')
    .flatMap((file) => {
      const words = file.path.split(WORD_SPLIT).map((word) => word.toLowerCase());
      return BOUNDARY_RULES.filter(([, pattern]) => words.some((word) => pattern.test(word))).map(([kind]) => ({ path: file.path, kind }));
    });
}
EOF_2
mkdir -p tests
cat > tests/file-classes.test.mjs <<'EOF_3'
import assert from 'node:assert/strict';
import test from 'node:test';
import { boundariesOf, categoryOf } from '../scripts/lib/diff-scope/file-classes.mjs';

const kindsOf = (paths) => Object.fromEntries(paths.map((file) => [file, boundariesOf([{ path: file, category: categoryOf(file) }]).map(({ kind }) => kind).join(', ') || 'none']));

test('input, parser and validate are boundary words', () => {
  assert.deepEqual(kindsOf(['src/input.ts', 'src/parser.ts', 'src/validate.ts', 'src/util.ts']), {
    'src/input.ts': 'input',
    'src/parser.ts': 'input',
    'src/validate.ts': 'input',
    'src/util.ts': 'none'
  });
});
EOF_3
git add -A
git commit -q -m 'base'
git apply <<'EOF_PATCH'
diff --git a/scripts/lib/diff-scope/file-classes.mjs b/scripts/lib/diff-scope/file-classes.mjs
index 5463ace..da14df8 100644
--- a/scripts/lib/diff-scope/file-classes.mjs
+++ b/scripts/lib/diff-scope/file-classes.mjs
@@ -7,9 +7,9 @@ const BOUNDARY_RULES = [
   ['auth', /^(?:auth[nz]?|authentication|authorization|login|logout|sessions?|oauth|jwt|tokens?|passwords?|permissions?|rbac|acl)$/],
   ['secrets', /^(?:secrets?|credentials?|env)$/],
   ['stored-format', /^(?:migrations?|schemas?|sql|prisma)$/],
-  ['money', /^(?:payments?|billing|stripe|invoices?)$/],
+  ['money', /^(?:payments?|billing|stripe|invoices?|fees?|pric(?:e|es|ing)|discounts?|refunds?)$/],
   ['security', /^(?:security|csrf|cors|crypto|sanitize[rs]?)$/],
-  ['input', /^(?:inputs?|parsers?|validat(?:e|es|ion|ors?))$/]
+  ['input', /^(?:inputs?|parsers?|validat(?:e|es|ion|ors?)|uploads?|webhooks?)$/]
 ];
 
 const WORD_SPLIT = /[^A-Za-z0-9]+|(?<=[a-z0-9])(?=[A-Z])/;
diff --git a/tests/file-classes.test.mjs b/tests/file-classes.test.mjs
index e55a3ec..caccf0c 100644
--- a/tests/file-classes.test.mjs
+++ b/tests/file-classes.test.mjs
@@ -12,3 +12,21 @@ test('input, parser and validate are boundary words', () => {
     'src/util.ts': 'none'
   });
 });
+
+const BOUNDARY_TABLE = {
+  'src/fees.js': 'money',
+  'src/pricing.ts': 'money',
+  'src/discount.ts': 'money',
+  'src/refunds.ts': 'money',
+  'src/billing/total.ts': 'money',
+  'src/checkout.ts': 'none',
+  'src/upload.ts': 'input',
+  'src/webhook.ts': 'input',
+  'src/userInput.ts': 'input',
+  'src/delete-user.ts': 'none',
+  'db/migrations/001.sql': 'stored-format'
+};
+
+test('each path gets its boundary or none', () => {
+  assert.deepEqual(kindsOf(Object.keys(BOUNDARY_TABLE)), BOUNDARY_TABLE);
+});
EOF_PATCH
git add -A
git commit -q -m 'feat(diff-scope): fees, prices, uploads and webhooks are a boundary'
