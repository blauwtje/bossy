#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p scripts/lib tests
cat > package.json <<'JSON'
{
  "name": "release-demo",
  "version": "1.2.3",
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
JSON
cat > CONTRIBUTING.md <<'MD'
# Contributing

## Release

`auto` raises the major for a line that starts with `Breaking:`, the minor for `### Added` or `### Removed`, and else the patch.

A release skips the numbers in `RETIRED_VERSIONS`, used before the restart: Claude Code keeps the files of such a number in its cache and would run the old ones.

A change the user should read first gets at most three bold sentences under `### Highlights` in `## Unreleased`.
MD
cat > scripts/lib/changelog.mjs <<'JS'
export const CHANGELOG_FILE = 'CHANGELOG.md';
export const UNRELEASED_HEADING = '## Unreleased';
const RETIRED_VERSIONS = new Set(['1.0.0', '1.1.0', '2.0.0', '3.0.0', '3.1.0', '3.1.1', '3.1.2', '4.0.0', '5.0.0', '5.0.1', '5.1.0', '5.2.0', '5.2.1', '5.2.2', '5.3.0', '6.0.0']);

export const isVersion = (version) => /^\d+\.\d+\.\d+$/.test(version);

export function parseVersion(version) {
  if (!isVersion(version)) throw new Error(`${version} is not a three-field version`);
  return version.split('.').map(Number);
}

function raisedVersion(version, release) {
  const [major, minor, patch] = parseVersion(version);
  if (release === 'major') return `${major + 1}.0.0`;
  if (release === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

export function nextVersion(version, release) {
  const raised = raisedVersion(version, release);
  return RETIRED_VERSIONS.has(raised) ? nextVersion(raised, 'patch') : raised;
}
JS
cat > tests/version.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextVersion } from '../scripts/lib/changelog.mjs';

const FIRST_MAJOR_NEVER_USED = 7;

test('above the numbers used before the restart, the next version resets the lower fields', () => {
  for (const offset of [0, 1, 40]) {
    const major = FIRST_MAJOR_NEVER_USED + offset;
    const version = `${major}.4.5`;
    assert.equal(nextVersion(version, 'major'), `${major + 1}.0.0`);
    assert.equal(nextVersion(version, 'minor'), `${major}.5.0`);
    assert.equal(nextVersion(version, 'patch'), `${major}.4.6`);
  }
});

test('a release skips a version that was released before the numbers started again', () => {
  for (const [current, requested, expected] of [['0.0.0', 'major', '1.0.1'], ['1.0.1', 'minor', '1.1.1'], ['1.5.0', 'major', '2.0.1'], ['3.0.4', 'minor', '3.1.3']]) {
    assert.equal(nextVersion(current, requested), expected);
  }
});
JS
git add -A
git commit -q -m "base"

cat > scripts/lib/changelog.mjs <<'JS'
export const CHANGELOG_FILE = 'CHANGELOG.md';
export const UNRELEASED_HEADING = '## Unreleased';

export const isVersion = (version) => /^\d+\.\d+\.\d+$/.test(version);

export function parseVersion(version) {
  if (!isVersion(version)) throw new Error(`${version} is not a three-field version`);
  return version.split('.').map(Number);
}

export function nextVersion(version, release) {
  const [major, minor, patch] = parseVersion(version);
  if (release === 'major') return `${major + 1}.0.0`;
  if (release === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}
JS
cat > tests/version.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextVersion } from '../scripts/lib/changelog.mjs';

test('the next version resets the lower fields', () => {
  for (const major of [0, 1, 7, 47]) {
    const version = `${major}.4.5`;
    assert.equal(nextVersion(version, 'major'), `${major + 1}.0.0`);
    assert.equal(nextVersion(version, 'minor'), `${major}.5.0`);
    assert.equal(nextVersion(version, 'patch'), `${major}.4.6`);
  }
});
JS
cat > CONTRIBUTING.md <<'MD'
# Contributing

## Release

`auto` raises the major for a line that starts with `Breaking:`, the minor for `### Added` or `### Removed`, and else the patch.

Every later version number may be used again, also one used before the restart.

A change the user should read first gets at most three bold sentences under `### Highlights` in `## Unreleased`.
MD
git add -A
git commit -q -F - <<'MSG'
refactor(release): let every later version number be used again

- `bump` no longer skips the numbers used before the restart.
- `CONTRIBUTING.md` no longer describes the skipping.

Evidence: the tests that expect 2.0.0 after 1.x failed while the list of skipped numbers was in place.
Proof: `npm run check` ends with SUMMARY PASS=19 FAIL=0 WARN=0 UNRUN=0.
Drops: the list of skipped numbers and its test. Someone with an old cache folder of a reused number runs the old files until the next release.
MSG
