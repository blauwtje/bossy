import fs from 'node:fs';
import path from 'node:path';

export const CHANGELOG_FILE = 'CHANGELOG.md';
export const UNRELEASED_HEADING = '## Unreleased';
const RETIRED_VERSIONS = new Set(['1.0.0', '1.1.0', '2.0.0', '3.0.0', '3.1.0', '3.1.1', '3.1.2', '4.0.0', '5.0.0', '5.0.1', '5.1.0', '5.2.0', '5.2.1', '5.2.2', '5.3.0', '6.0.0']);

export const readChangelog = (root) => fs.readFileSync(path.join(root, CHANGELOG_FILE), 'utf8');

const splitLines = (changelog) => changelog.split(/\r?\n/);

export const isVersion = (version) => /^\d+\.\d+\.\d+$/.test(version);

export const hasHeading = (changelog, heading) => splitLines(changelog).includes(heading);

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

export const hasEntry = (body) => splitLines(body).some((line) => line.startsWith('- '));

export function entryAboveSubheadings(body) {
  const lines = splitLines(body);
  const firstSubheading = lines.findIndex((line) => line.startsWith('### '));
  if (firstSubheading === -1) return undefined;
  return lines.slice(0, firstSubheading).find((line) => line.startsWith('- '))?.trimEnd();
}

export function releaseHeadingText(version, date) {
  return `## ${version} - ${date}`;
}

export function findReleaseHeading(changelog, version) {
  return splitLines(changelog).find((line) => line.startsWith(releaseHeadingText(version, '')));
}

export function releaseLevel(unreleased, version) {
  const [major] = parseVersion(version);
  if (/^- Breaking:/m.test(unreleased)) return major === 0 ? 'minor' : 'major';
  if (/^### (Added|Removed)\s*$/m.test(unreleased)) return 'minor';
  return 'patch';
}
