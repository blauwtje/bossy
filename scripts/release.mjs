import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { CHANGELOG_FILE, duplicateSubheadings, entryAboveSubheadings, findReleaseHeading, hasEntry, nextVersion, readChangelog, releaseHeadingText, releaseLevel, sectionBody, UNRELEASED_HEADING } from './lib/changelog.mjs';
import { hasTag, releaseNotes } from './lib/release-notes.mjs';
import { MANIFEST_FILES, PACKAGE_FILE, PLUGIN_FILE, readJson, ROOT } from './lib/root.mjs';

const USAGE = 'usage: release.mjs bump [auto|patch|minor|major] | notes [version] | start <summary> | tag <version> | title <version> [summary]';

const LOCKFILE = 'package-lock.json';
const UNRELEASED_LINE = new RegExp(`^${UNRELEASED_HEADING}$`, 'm');
const RELEASES = ['auto', 'patch', 'minor', 'major'];
const SUMMARY_LIMIT = 60;

function refuse(message) {
  console.error(message);
  process.exit(1);
}

function refuseDuplicates(body, section) {
  const [heading] = duplicateSubheadings(body);
  if (heading !== undefined) refuse(`${CHANGELOG_FILE} has "${heading}" twice under "${section}": merge them into one before releasing`);
}

function refuseStrayEntry(body, section) {
  const entry = entryAboveSubheadings(body);
  if (entry !== undefined) refuse(`${CHANGELOG_FILE} has "${entry}" above the first subheading under "${section}": move it under a subheading before releasing`);
}

function bump(requested = 'auto') {
  if (!RELEASES.includes(requested)) refuse(`unknown release ${requested}; expected one of ${RELEASES.join(', ')}`);

  const current = readJson(ROOT, PLUGIN_FILE).version;
  const changelog = readChangelog(ROOT);
  const unreleased = sectionBody(changelog, UNRELEASED_HEADING);
  if (!hasEntry(unreleased)) refuse(`${CHANGELOG_FILE} holds no entry under "${UNRELEASED_HEADING}": nothing to release`);

  const release = requested === 'auto' ? releaseLevel(unreleased, current) : requested;
  const next = nextVersion(current, release);
  const versionField = new RegExp(`("version":\\s*")${current.replace(/\./g, '\\.')}(")`, 'g');

  const rewritten = [];
  for (const manifest of MANIFEST_FILES) {
    const before = fs.readFileSync(path.join(ROOT, manifest), 'utf8');
    const after = before.replace(versionField, `$1${next}$2`);
    if (after === before) refuse(`${manifest} carries no version ${current}; align the manifests by hand and rerun`);
    rewritten.push({ file: manifest, after });
  }

  const lockBefore = fs.readFileSync(path.join(ROOT, LOCKFILE), 'utf8');
  const lockAfter = lockBefore
    .replace(/^(\{\s*"name":\s*"[^"]*",\s*"version":\s*")[^"]*(")/, `$1${next}$2`)
    .replace(/("packages":\s*\{\s*"":\s*\{[^{}]*?"version":\s*")[^"]*(")/, `$1${next}$2`);
  if (lockAfter.split(`"${next}"`).length - 1 < 2) refuse(`${LOCKFILE} lacks its top-level or packages[""] version field; fix it by hand and rerun`);
  rewritten.push({ file: LOCKFILE, after: lockAfter });

  const today = new Date().toISOString().slice(0, 10);
  rewritten.push({ file: CHANGELOG_FILE, after: changelog.replace(UNRELEASED_LINE, `${UNRELEASED_HEADING}\n\n${releaseHeadingText(next, today)}`) });

  for (const { file, after } of rewritten) {
    fs.writeFileSync(path.join(ROOT, file), after);
  }

  console.log(`${current} -> ${next} (${release}) in ${rewritten.map(({ file }) => file).join(', ')}`);
}

function notes(requested) {
  const version = requested ?? readJson(ROOT, PLUGIN_FILE).version;
  const changelog = readChangelog(ROOT);
  const heading = findReleaseHeading(changelog, version);
  if (heading === undefined) refuse(`${CHANGELOG_FILE} has no "${releaseHeadingText(version, '<date>')}" section; run npm run release -- bump first`);
  const body = sectionBody(changelog, heading);
  refuseDuplicates(body, heading);
  const repositoryUrl = String(readJson(ROOT, PACKAGE_FILE).repository).replace(/\.git$/, '');
  console.log(releaseNotes(ROOT, version, body, repositoryUrl));
}

function checkSummary(summary) {
  if (/[\r\n]/.test(summary)) refuse('The release summary must be one line');
  if (summary.length > SUMMARY_LIMIT) refuse(`The release summary has ${summary.length} characters; the limit is ${SUMMARY_LIMIT}`);
}

function start(summary = '') {
  checkSummary(summary.trim());
  const unreleased = sectionBody(readChangelog(ROOT), UNRELEASED_HEADING);
  if (!hasEntry(unreleased)) refuse('CHANGELOG.md records nothing under ## Unreleased, so there is nothing to release');
  refuseDuplicates(unreleased, UNRELEASED_HEADING);
  refuseStrayEntry(unreleased, UNRELEASED_HEADING);
}

function tag(version) {
  const name = `v${version}`;
  if (hasTag(ROOT, name)) refuse(`The tag ${name} already exists`);
}

function title(version, summary = '') {
  const trimmed = summary.trim();
  checkSummary(trimmed);
  console.log(trimmed === '' ? `v${version}` : `v${version}: ${trimmed}`);
}

const COMMANDS = { bump, notes, start, tag, title };
const [command, ...args] = process.argv.slice(2);

if (!Object.hasOwn(COMMANDS, command)) refuse(USAGE);
COMMANDS[command](...args);
