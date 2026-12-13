import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { gitResult, gitText } from '#git';
import { CHANGELOG_FILE, duplicateSubheadings, entryAboveSubheadings, findReleaseHeading, hasEntry, nextVersion, readChangelog, releaseHeadingText, releaseLevel, sectionBody, UNRELEASED_HEADING } from './lib/changelog.mjs';
import { MANIFEST_FILES, PACKAGE_FILE, PLUGIN_FILE, readJson, ROOT } from './lib/root.mjs';

const USAGE = 'usage: release.mjs bump [auto|patch|minor|major] | notes [version] | start <summary> | tag <version> | title <version> [summary]';

const LOCKFILE = 'package-lock.json';
const UNRELEASED_LINE = new RegExp(`^${UNRELEASED_HEADING}$`, 'm');
const RELEASES = ['auto', 'patch', 'minor', 'major'];
const SUMMARY_LIMIT = 60;
const SECTIONS = new Map([['Highlights', 'Highlights'], ['Added', 'New'], ['Changed', 'Improved'], ['Fixed', 'Fixed'], ['Removed', 'Removed']]);
const SQUASH_SUBJECT = /\(#(\d+)\)$/;
const PULL_REQUEST_MERGE = /^Merge pull request #(\d+) from /;
const BRANCH_MERGE = /^Merge branch '([^']+)'/;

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
  const packageJson = readJson(ROOT, PACKAGE_FILE);
  const version = requested ?? readJson(ROOT, PLUGIN_FILE).version;

  const changelog = readChangelog(ROOT);
  const heading = findReleaseHeading(changelog, version);
  if (heading === undefined) refuse(`${CHANGELOG_FILE} has no "${releaseHeadingText(version, '<date>')}" section; run npm run release -- bump first`);

  const tag = `v${version}`;
  const reference = gitResult(ROOT, ['rev-parse', '--verify', '--quiet', `refs/tags/${tag}`]).status === 0 ? tag : 'HEAD';
  const described = gitResult(ROOT, ['describe', '--tags', '--abbrev=0', '--match', 'v*', `${reference}^`]);
  const previous = described.status === 0 ? described.stdout.trim() : undefined;
  const range = previous === undefined ? reference : `${previous}..${reference}`;
  const repositoryUrl = String(packageJson.repository).replace(/\.git$/, '');

  const firstParentShas = new Set(gitText(ROOT, ['rev-list', '--first-parent', range]).split('\n'));

  function mergesBringing(sha) {
    const merges = [];
    for (const line of gitText(ROOT, ['log', '--merges', '--ancestry-path', '--format=%H%x09%P%x09%s', `${sha}..${reference}`]).split('\n')) {
      if (line === '') continue;
      const [hash, parents, subject] = line.split('\t');
      const firstParent = parents.split(' ')[0];
      if (gitResult(ROOT, ['merge-base', '--is-ancestor', sha, firstParent]).status !== 0) merges.push({ hash, subject });
    }
    return merges.filter((merge) => firstParentShas.has(merge.hash)).concat(merges.filter((merge) => !firstParentShas.has(merge.hash)));
  }

  function mergeSource(sha) {
    const merges = mergesBringing(sha);
    const pullRequestMerge = merges.map((merge) => merge.subject.match(PULL_REQUEST_MERGE)).find(Boolean);
    if (pullRequestMerge) return `#${pullRequestMerge[1]}`;
    const branchMerge = merges.map((merge) => merge.subject.match(BRANCH_MERGE)).find(Boolean);
    return branchMerge ? `branch \`${branchMerge[1]}\`` : undefined;
  }

  function changelogLineSource(line) {
    const addingCommit = gitText(ROOT, ['log', '--reverse', '--format=%H%x09%h%x09%s', `-S${line}`, range, '--', CHANGELOG_FILE]).split('\n')[0];
    if (!addingCommit) return undefined;
    const [sha, short, subject] = addingCommit.split('\t');
    const squash = subject.match(SQUASH_SUBJECT);
    if (squash) return `#${squash[1]}`;
    return mergeSource(sha) ?? `[\`${short}\`](${repositoryUrl}/commit/${sha})`;
  }

  function attributed(text) {
    return text.split('\n').map((line) => {
      if (!line.startsWith('- ')) return line;
      const origin = changelogLineSource(line.trimEnd());
      return origin === undefined ? line : `${line.trimEnd()} (${origin})`;
    }).join('\n');
  }

  const body = sectionBody(changelog, heading);
  refuseDuplicates(body, heading);
  const subsections = new Map();
  for (const block of body.split(/^(?=### )/m)) {
    const match = block.match(/^### (.+)\n([\s\S]*)$/);
    if (match) subsections.set(match[1].trim(), match[2].trim());
  }

  const known = [...SECTIONS.keys()].filter((name) => subsections.has(name));
  const unknown = [...subsections.keys()].filter((name) => !SECTIONS.has(name));
  const parts = [...known, ...unknown].map((name) => `## ${SECTIONS.get(name) ?? name}\n\n${attributed(subsections.get(name))}`);
  if (subsections.size === 0) parts.push(attributed(body));

  if (previous !== undefined) {
    parts.push(`Full diff: [${previous}...${tag}](${repositoryUrl}/compare/${previous}...${tag})`);
  }

  parts.push('Update: claude plugin marketplace update blauwtje, then claude plugin update bossy@blauwtje.');

  console.log(parts.join('\n\n'));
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
  if (gitResult(ROOT, ['rev-parse', '--verify', '--quiet', `refs/tags/${name}`]).status === 0) refuse(`The tag ${name} already exists`);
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
