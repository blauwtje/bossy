import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { CHANGELOG_FILE, parseVersion, releaseHeadingText, releaseLevel, sectionBody, UNRELEASED_HEADING } from './lib/changelog.mjs';
import { MANIFEST_FILES, PLUGIN_FILE, readJson, ROOT } from './lib/root.mjs';

const LOCKFILE = 'package-lock.json';
const UNRELEASED_LINE = new RegExp(`^${UNRELEASED_HEADING}$`, 'm');
const RELEASES = ['auto', 'patch', 'minor', 'major'];

function raise(version, release) {
  const [major, minor, patch] = parseVersion(version);
  if (release === 'major') return `${major + 1}.0.0`;
  if (release === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

const requested = process.argv[2] ?? 'auto';
if (!RELEASES.includes(requested)) {
  console.error(`unknown release ${requested}; expected one of ${RELEASES.join(', ')}`);
  process.exit(1);
}

const current = readJson(ROOT, PLUGIN_FILE).version;

const changelog = fs.readFileSync(path.join(ROOT, CHANGELOG_FILE), 'utf8');
const unreleased = sectionBody(changelog, UNRELEASED_HEADING);
if (unreleased === '') {
  console.error(`${CHANGELOG_FILE} holds no entry under "${UNRELEASED_HEADING}": nothing to release`);
  process.exit(1);
}

const release = requested === 'auto' ? releaseLevel(unreleased, current) : requested;
const next = raise(current, release);
const versionField = new RegExp(`("version":\\s*")${current.replace(/\./g, '\\.')}(")`, 'g');

const rewritten = [];
for (const manifest of MANIFEST_FILES) {
  const before = fs.readFileSync(path.join(ROOT, manifest), 'utf8');
  const after = before.replace(versionField, `$1${next}$2`);
  if (after === before) {
    console.error(`${manifest} carries no version ${current}; align the manifests by hand and rerun`);
    process.exit(1);
  }
  rewritten.push({ file: manifest, after });
}

const lockBefore = fs.readFileSync(path.join(ROOT, LOCKFILE), 'utf8');
const lockAfter = lockBefore
  .replace(/^(\{\s*"name":\s*"[^"]*",\s*"version":\s*")[^"]*(")/, `$1${next}$2`)
  .replace(/("packages":\s*\{\s*"":\s*\{[^{}]*?"version":\s*")[^"]*(")/, `$1${next}$2`);
if (lockAfter.split(`"${next}"`).length - 1 < 2) {
  console.error(`${LOCKFILE} lacks its top-level or packages[""] version field; fix it by hand and rerun`);
  process.exit(1);
}
rewritten.push({ file: LOCKFILE, after: lockAfter });

const today = new Date().toISOString().slice(0, 10);
const dated = changelog.replace(UNRELEASED_LINE, `${UNRELEASED_HEADING}\n\n${releaseHeadingText(next, today)}`);
rewritten.push({ file: CHANGELOG_FILE, after: dated });

for (const { file, after } of rewritten) {
  fs.writeFileSync(path.join(ROOT, file), after);
}

const files = rewritten.map(({ file }) => file);
console.log(`${current} -> ${next} (${release}) in ${files.join(', ')}`);
