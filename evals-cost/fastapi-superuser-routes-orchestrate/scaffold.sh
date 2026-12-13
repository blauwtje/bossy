#!/usr/bin/env bash
set -euo pipefail
tarball="$(cd "$(dirname "${BASH_SOURCE[0]}")/../repos" && pwd)/full-stack-fastapi-template-cd83fc1.tar.gz"
expected="$(cut -d' ' -f1 "$tarball.sha256")"
actual="$(node -e 'process.stdout.write(require("node:crypto").createHash("sha256").update(require("node:fs").readFileSync(process.argv[1])).digest("hex"))' "$tarball")"
if [ "$actual" != "$expected" ]; then
  echo "sha256 of $tarball is $actual, expected $expected" >&2
  exit 1
fi
tar xzf "$tarball"
node -e 'const fs = require("node:fs"); const pkg = JSON.parse(fs.readFileSync("package.json", "utf8")); pkg.scripts.test = "node --test"; fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n")'
mkdir -p bench-checks
cat > bench-checks/backend-syntax.test.mjs <<'JS'
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

test('every backend Python file parses', () => {
  const files = spawnSync('git', ['ls-files', '-co', '--exclude-standard', 'backend/*.py'], { encoding: 'utf8' }).stdout.trim().split('\n');
  const result = spawnSync('python3', ['-c', 'import ast, sys\nfor name in sys.argv[1:]:\n    ast.parse(open(name).read(), name)', ...files], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});
JS
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore: import full-stack-fastapi-template at cd83fc1"
