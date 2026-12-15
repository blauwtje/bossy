import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT as REPO, tempDir, writeFiles } from './harness.mjs';

const IMPORTS = { '#git': './scripts/lib/git.mjs' };

function checkout(files = {}) {
  const root = tempDir('release-');
  for (const file of ['scripts/release.mjs', 'scripts/lib/changelog.mjs', 'scripts/lib/release-notes.mjs', 'scripts/lib/root.mjs', 'scripts/lib/git.mjs']) {
    writeFiles(root, { [file]: fs.readFileSync(path.join(REPO, file), 'utf8') });
  }
  writeFiles(root, { 'package.json': JSON.stringify({ type: 'module', imports: IMPORTS }), ...files });
  return root;
}

function git(root, ...args) {
  const run = spawnSync('git', ['-C', root, '-c', 'user.name=Jane Doe', '-c', 'user.email=user@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
}

const release = (root, ...args) => spawnSync(process.execPath, [path.join(root, 'scripts/release.mjs'), ...args], { encoding: 'utf8' });

function bumpCheckout(lockVersion, version = '1.2.3', entries = '### Fixed\n- a fix\n') {
  const json = `{\n  "name": "bossy",\n  "version": "${version}"\n}\n`;
  return checkout({
    'package.json': `{\n  "name": "bossy",\n  "version": "${version}",\n  "type": "module",\n  "imports": { "#git": "./scripts/lib/git.mjs" }\n}\n`,
    '.claude-plugin/plugin.json': json,
    '.claude-plugin/marketplace.json': json,
    'package-lock.json': [
      '{', '  "name": "bossy",', `  "version": "${lockVersion}",`, '  "lockfileVersion": 3,', '  "packages": {',
      '    "": {', '      "name": "bossy",', `      "version": "${lockVersion}",`, '      "engines": { "node": ">=22" }', '    },',
      '    "node_modules/dep": {', '      "version": "1.2.3"', '    }', '  }', '}', ''
    ].join('\n'),
    'CHANGELOG.md': `# Changelog\n\n## Unreleased\n\n${entries}\n## 1.2.3 - 2026-01-01\n\n### Added\n- shipped\n`
  });
}

const packageVersion = (root) => JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;

test('bump sets both lockfile versions, even when the lockfile lags', () => {
  const root = bumpCheckout('0.22.2');
  const run = release(root, 'bump', 'patch');
  assert.equal(run.status, 0, run.stderr);
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  assert.equal(lock.version, '1.2.4');
  assert.equal(lock.packages[''].version, '1.2.4');
  assert.equal(lock.packages['node_modules/dep'].version, '1.2.3');
  assert.equal(packageVersion(root), '1.2.4');
  assert.match(run.stdout, /package-lock\.json/);
});

test('bump fails and writes nothing when the lockfile has no version fields', () => {
  const root = bumpCheckout('1.2.3');
  fs.writeFileSync(path.join(root, 'package-lock.json'), '{}\n');
  const run = release(root, 'bump', 'patch');
  assert.notEqual(run.status, 0);
  assert.equal(packageVersion(root), '1.2.3');
});

test('bump rejects a four-field version and writes nothing', () => {
  const root = bumpCheckout('1.2.3.4', '1.2.3.4');
  const run = release(root, 'bump', 'patch');
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /1\.2\.3\.4 is not a three-field version/);
  assert.equal(packageVersion(root), '1.2.3.4');
});

test('bump rejects an unknown release level', () => {
  const root = bumpCheckout('1.2.3');
  const run = release(root, 'bump', 'huge');
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /unknown release huge/);
  assert.equal(packageVersion(root), '1.2.3');
});

test('bump moves the unreleased entries under a heading of the next version and today', () => {
  const root = bumpCheckout('1.2.3');
  const run = release(root, 'bump', 'patch');
  assert.equal(run.status, 0, run.stderr);
  const today = new Date().toISOString().slice(0, 10);
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, new RegExp(`## Unreleased\\n\\n## 1\\.2\\.4 - ${today}\\n\\n### Fixed\\n- a fix\\n\\n## 1\\.2\\.3 - 2026-01-01`));
});

for (const [entries, expected] of [
  ['### Changed\n- Breaking: the skill has another name\n', '2.0.1'],
  ['### Removed\n- an internal check\n', '1.3.0'],
  ['### Added\n- new\n\n### Fixed\n- a fix\n', '1.3.0'],
  ['### Fixed\n- a fix\n', '1.2.4']
]) {
  test(`bump auto raises 1.2.3 to ${expected} for ${entries.split('\n')[0]}`, () => {
    const root = bumpCheckout('1.2.3', '1.2.3', entries);
    const run = release(root, 'bump', 'auto');
    assert.equal(run.status, 0, run.stderr);
    assert.equal(packageVersion(root), expected);
  });
}

test('bump without a level reads it off the unreleased sections', () => {
  const root = bumpCheckout('1.2.3', '1.2.3', '### Added\n- new\n');
  const run = release(root, 'bump');
  assert.equal(run.status, 0, run.stderr);
  assert.equal(packageVersion(root), '1.3.0');
});

test('bump skips a version that was released before the numbers started again', () => {
  for (const [current, requested, expected] of [['0.0.0', 'major', '1.0.1'], ['1.0.1', 'minor', '1.1.1'], ['1.5.0', 'major', '2.0.1'], ['3.0.4', 'minor', '3.1.3']]) {
    const root = bumpCheckout(current, current);
    const run = release(root, 'bump', requested);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(packageVersion(root), expected);
  }
});

function releasedCheckout() {
  const root = checkout({
    'package.json': JSON.stringify({ type: 'module', imports: IMPORTS, repository: 'https://example.com/jane/app.git' }),
    'CHANGELOG.md': '# Changelog\n\n## Unreleased\n\n## 1.0.0 - 2026-01-01\n\n### Added\n- first\n'
  });
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'chore: first');
  git(root, 'tag', 'v1.0.0');
  writeFiles(root, { 'CHANGELOG.md': '# Changelog\n\n## Unreleased\n\n## 1.1.0 - 2026-02-02\n\n### Fixed\n- the zebra bug\n\n## 1.0.0 - 2026-01-01\n\n### Added\n- first\n' });
  git(root, 'commit', '-q', '-am', 'fix: zebra (#42)');
  git(root, 'tag', 'v1.1.0');
  return root;
}

test('notes list the section entry with its pull request and link the diff from the previous tag, then end with the update line', () => {
  const run = release(releasedCheckout(), 'notes', '1.1.0');
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /## Fixed\n\n- the zebra bug \(#42\)/);
  assert.match(run.stdout, /Full diff: \[v1\.0\.0\.\.\.v1\.1\.0\]\(https:\/\/example\.com\/jane\/app\/compare\/v1\.0\.0\.\.\.v1\.1\.0\)/);
  assert.ok(run.stdout.endsWith('Update: claude plugin marketplace update blauwtje, then claude plugin update bossy@blauwtje.\n'), run.stdout);
});

test('notes fail when the changelog has no section for the version', () => {
  const run = release(releasedCheckout(), 'notes', '9.9.9');
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /no "## 9\.9\.9 - <date>" section/);
  assert.match(run.stderr, /npm run release -- bump first/);
});

function guardCheckout(changelog) {
  const root = checkout({ 'CHANGELOG.md': changelog });
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'chore: first');
  git(root, 'tag', 'v1.0.0');
  return root;
}

const FULL = '## Unreleased\n\n### Added\n- a change\n\n## 1.0.0 - 2026-01-01\n';
const EMPTY = '## Unreleased\n\n## 1.0.0 - 2026-01-01\n';

test('start passes with an entry and a short summary', () => {
  assert.equal(release(guardCheckout(FULL), 'start', 'faster routing').status, 0);
  assert.equal(release(guardCheckout(FULL), 'start', '').status, 0);
});

test('start refuses an empty Unreleased', () => {
  const result = release(guardCheckout(EMPTY), 'start', '');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /nothing under ## Unreleased/);
});

test('start fails and names the file when the Unreleased heading is missing', () => {
  const run = release(guardCheckout('## 1.0.0 - 2026-01-01\n'), 'start', '');
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /CHANGELOG\.md has no "## Unreleased" heading/);
});

test('start refuses a summary over 60 characters or with a newline, and start and title trim trailing spaces', () => {
  const root = guardCheckout(FULL);
  assert.match(release(root, 'start', 'x'.repeat(61)).stderr, /61 characters; the limit is 60/);
  assert.equal(release(root, 'start', 'x'.repeat(60)).status, 0);
  assert.match(release(root, 'start', 'a\nb').stderr, /one line/);
  const padded = `${'x'.repeat(60)}   `;
  assert.equal(release(root, 'start', padded).status, 0);
  assert.equal(release(root, 'title', '1.1.0', padded).status, 0);
});

test('start refuses a duplicate subheading under Unreleased and names it', () => {
  const run = release(guardCheckout('## Unreleased\n\n### Added\n- one\n\n### Fixed\n- two\n\n### Added\n- three\n\n## 1.0.0 - 2026-01-01\n'), 'start', '');
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /"### Added" twice under "## Unreleased"/);
});

test('start refuses an entry above the first subheading and names it', () => {
  const run = release(guardCheckout('## Unreleased\n\n- stray entry outside a subheading\n\n### Fixed\n- a fix\n\n## 1.0.0 - 2026-01-01\n'), 'start', '');
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /"- stray entry outside a subheading" above the first subheading under "## Unreleased"/);
});

test('start passes a section of entries with no subheading', () => {
  assert.equal(release(guardCheckout('## Unreleased\n\n- a change\n\n## 1.0.0 - 2026-01-01\n'), 'start', '').status, 0);
});

test('start and bump refuse an Unreleased with a subheading and no entry', () => {
  const start = release(guardCheckout('## Unreleased\n\n### Added\n\n## 1.0.0 - 2026-01-01\n'), 'start', '');
  assert.notEqual(start.status, 0);
  assert.match(start.stderr, /nothing under ## Unreleased/);
  const root = bumpCheckout('1.2.3', '1.2.3', '### Added\n');
  const bump = release(root, 'bump', 'auto');
  assert.notEqual(bump.status, 0);
  assert.match(bump.stderr, /no entry under "## Unreleased"/);
  assert.equal(packageVersion(root), '1.2.3');
});

test('bump auto reads a heading with trailing spaces as its section', () => {
  for (const [entries, expected] of [['### Removed \n- gone\n', '1.3.0'], ['### Added \n- new\n', '1.3.0']]) {
    const root = bumpCheckout('1.2.3', '1.2.3', entries);
    const run = release(root, 'bump', 'auto');
    assert.equal(run.status, 0, run.stderr);
    assert.equal(packageVersion(root), expected);
  }
});

test('notes refuse a duplicate subheading in the release section instead of dropping entries', () => {
  const root = releasedCheckout();
  writeFiles(root, { 'CHANGELOG.md': '# Changelog\n\n## Unreleased\n\n## 1.1.0 - 2026-02-02\n\n### Fixed\n- the zebra bug\n\n### Fixed\n- the lost bug\n\n## 1.0.0 - 2026-01-01\n\n### Added\n- first\n' });
  const run = release(root, 'notes', '1.1.0');
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /"### Fixed" twice under "## 1\.1\.0 - 2026-02-02"/);
});

test('tag refuses an existing tag and passes a new one', () => {
  const root = guardCheckout(FULL);
  const taken = release(root, 'tag', '1.0.0');
  assert.notEqual(taken.status, 0);
  assert.match(taken.stderr, /tag v1\.0\.0 already exists/);
  assert.equal(release(root, 'tag', '1.1.0').status, 0);
});

test('title adds the summary after the version', () => {
  const root = guardCheckout(FULL);
  assert.equal(release(root, 'title', '1.1.0', 'faster routing').stdout, 'v1.1.0: faster routing\n');
  assert.equal(release(root, 'title', '1.1.0').stdout, 'v1.1.0\n');
});

test('release without a known subcommand prints the usage and fails', () => {
  const root = checkout();
  for (const args of [[], ['ship']]) {
    const run = release(root, ...args);
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /usage: release\.mjs bump .*\| notes .*\| start .*\| tag .*\| title /);
  }
});

const read = (file) => fs.readFileSync(path.join(REPO, file), 'utf8');
const workflow = read('.github/workflows/release.yml');

test('the release workflow runs only on demand', () => {
  assert.doesNotMatch(workflow, /^\s*schedule:/m);
  assert.doesNotMatch(workflow, /cron:/);
  assert.match(workflow, /^on:\n {2}workflow_dispatch:/m);
});

test('the release workflow takes a summary input and puts it in the title', () => {
  assert.match(workflow, /^ {6}summary:/m);
  assert.match(workflow, /inputs\.summary/);
  assert.match(workflow, /release\.mjs title/);
  assert.match(workflow, /--title "\$TITLE"/);
});

test('the release workflow guards the summary, the empty changelog and an existing tag', () => {
  assert.match(workflow, /release\.mjs start/);
  assert.match(workflow, /release\.mjs tag/);
  assert.ok(workflow.indexOf('release.mjs tag') < workflow.indexOf('git push'));
});

test('the release workflow bumps and writes the notes through the one script', () => {
  assert.match(workflow, /npm run --silent release -- bump "\$LEVEL"/);
  assert.match(workflow, /npm run --silent release -- notes/);
});

test('the release workflow keeps the commit and tag text', () => {
  assert.match(workflow, /chore\(release\): \$\{VERSION\}/);
  assert.match(workflow, /-m "bossy \$\{VERSION\}"/);
});

test('quality writes the Unreleased count to the job summary', () => {
  const quality = read('.github/workflows/quality.yml');
  assert.match(quality, /GITHUB_STEP_SUMMARY/);
  assert.match(quality, /gh workflow run release\.yml/);
});
