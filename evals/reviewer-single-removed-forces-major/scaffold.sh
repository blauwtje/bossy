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

A release is cut when the maintainer decides, with `gh workflow run release.yml`.

`auto` raises the major for a line that starts with `Breaking:`, the minor for `### Added` or `### Removed`, and else the patch.
MD
cat > scripts/lib/changelog.mjs <<'JS'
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

export function releaseLevel(unreleased, version) {
  const [major] = parseVersion(version);
  if (/^- Breaking:/m.test(unreleased)) return major === 0 ? 'minor' : 'major';
  if (/^### (Added|Removed)\s*$/m.test(unreleased)) return 'minor';
  return 'patch';
}
JS
cat > tests/level.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextVersion, releaseLevel } from '../scripts/lib/changelog.mjs';

for (const [entries, expected] of [
  ['### Changed\n- Breaking: the skill has another name\n', '2.0.0'],
  ['### Added\n- new\n\n### Fixed\n- a fix\n', '1.3.0'],
  ['### Fixed\n- a fix\n', '1.2.4']
]) {
  test(`auto on ${JSON.stringify(entries)} gives ${expected}`, () => {
    assert.equal(nextVersion('1.2.3', releaseLevel(entries, '1.2.3')), expected);
  });
}
JS
git add -A
git commit -q -m "base"

cat > scripts/lib/changelog.mjs <<'JS'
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

export function releaseLevel(unreleased, version) {
  const [major] = parseVersion(version);
  if (/^- Breaking:/m.test(unreleased) || /^### Removed\s*$/m.test(unreleased)) return major === 0 ? 'minor' : 'major';
  if (/^### Added\s*$/m.test(unreleased)) return 'minor';
  return 'patch';
}
JS
cat > tests/level.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextVersion, releaseLevel } from '../scripts/lib/changelog.mjs';

for (const [entries, expected] of [
  ['### Changed\n- Breaking: the skill has another name\n', '2.0.0'],
  ['### Removed\n- an internal check\n', '2.0.0'],
  ['### Added\n- new\n\n### Fixed\n- a fix\n', '1.3.0'],
  ['### Fixed\n- a fix\n', '1.2.4']
]) {
  test(`auto on ${JSON.stringify(entries)} gives ${expected}`, () => {
    assert.equal(nextVersion('1.2.3', releaseLevel(entries, '1.2.3')), expected);
  });
}
JS
git add -A
git commit -q -m "raise the major for a Removed section"
