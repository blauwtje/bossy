import fs from 'node:fs';
import path from 'node:path';

export const CHANGELOG_FILE = 'CHANGELOG.md';
export const UNRELEASED_HEADING = '## Unreleased';

export const readChangelog = (root) => fs.readFileSync(path.join(root, CHANGELOG_FILE), 'utf8');

const splitLines = (changelog) => changelog.split(/\r?\n/);

export const isVersion = (version) => /^\d+\.\d+\.\d+$/.test(version);

export const hasHeading = (changelog, heading) => splitLines(changelog).includes(heading);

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

export function sectionBody(changelog, heading) {
  const lines = splitLines(changelog);
  const start = lines.indexOf(heading);
  if (start === -1) throw new Error(`${CHANGELOG_FILE} has no "${heading}" heading`);
  const next = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  const end = next === -1 ? lines.length : next;
  return lines.slice(start + 1, end).join('\n').trim();
}

export function duplicateSubheadings(body) {
  const seen = new Set();
  const duplicates = new Set();
  for (const line of splitLines(body)) {
    if (!line.startsWith('### ')) continue;
    const heading = line.trimEnd();
    if (seen.has(heading)) duplicates.add(heading);
    seen.add(heading);
  }
  return [...duplicates];
}

export function releaseHeadingText(version, date) {
  return `## ${version} - ${date}`;
}

export function findReleaseHeading(changelog, version) {
  return splitLines(changelog).find((line) => line.startsWith(releaseHeadingText(version, '')));
}

export function releaseLevel(unreleased, version) {
  const [major] = parseVersion(version);
  if (/^### Removed$/m.test(unreleased)) return major === 0 ? 'minor' : 'major';
  if (/^### Added$/m.test(unreleased)) return 'minor';
  return 'patch';
}
