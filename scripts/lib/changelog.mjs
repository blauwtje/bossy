export const CHANGELOG_FILE = 'CHANGELOG.md';
export const UNRELEASED_HEADING = '## Unreleased';
const THREE_FIELDS = /^\d+\.\d+\.\d+$/;

const splitLines = (changelog) => changelog.split(/\r?\n/);

export const isVersion = (version) => THREE_FIELDS.test(version);

export const hasHeading = (changelog, heading) => splitLines(changelog).includes(heading);

export function parseVersion(version) {
  if (!isVersion(version)) throw new Error(`${version} is not a three-field version`);
  return version.split('.').map(Number);
}

export function sectionBody(changelog, heading) {
  const lines = splitLines(changelog);
  const start = lines.indexOf(heading);
  if (start === -1) throw new Error(`${CHANGELOG_FILE} has no "${heading}" heading`);
  const next = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  const end = next === -1 ? lines.length : next;
  return lines.slice(start + 1, end).join('\n').trim();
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
