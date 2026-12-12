import fs from 'node:fs';
import path from 'node:path';
import { CHANGELOG_FILE, hasHeading, sectionBody, UNRELEASED_HEADING } from '../lib/changelog.mjs';
import { CASE } from './case-origin.mjs';
import { BASE_REF } from './plugin-version.mjs';
import { gitResult } from '#git';

const COUNTED = [':(glob)agents/*.md', ':(glob)skills/**/*.md'];

const nulFields = (repository, args) => gitResult(repository.root, args).stdout.split('\0').filter(Boolean);

const untracked = (repository, pathspecs) => nulFields(repository, ['ls-files', '-z', '--others', '--exclude-standard', '--', ...pathspecs]);

function netLines(repository, base) {
  const tracked = nulFields(repository, ['diff', '--numstat', '--no-renames', '-z', base, '--', ...COUNTED]).map((entry) => {
    const [added, deleted, file] = entry.split('\t');
    return { file, net: Number(added) - Number(deleted) };
  });
  const added = untracked(repository, COUNTED).map((file) => ({ file, net: repository.lines(repository.join(file)).length }));
  return [...tracked, ...added];
}

function caseProof(repository, base) {
  const changed = nulFields(repository, ['diff', '--name-only', '--no-renames', '--diff-filter=AM', '-z', base]);
  return [...changed, ...untracked(repository, [])].find((file) => CASE.test(file));
}

const unreleasedLines = (changelog) => (hasHeading(changelog, UNRELEASED_HEADING) ? sectionBody(changelog, UNRELEASED_HEADING).split('\n') : []);

function changelogProof(repository, base) {
  const file = repository.join(CHANGELOG_FILE);
  if (!fs.existsSync(file)) return undefined;
  const earlier = new Set(unreleasedLines(gitResult(repository.root, ['show', `${base}:${CHANGELOG_FILE}`]).stdout));
  const added = unreleasedLines(repository.text(file)).filter((line) => !earlier.has(line));
  const cases = repository.listedFiles((entry) => CASE.test(entry)).map((found) => path.basename(path.dirname(found)));
  const named = cases.find((name) => added.some((line) => line.includes(`\`${name}\``)));
  return named === undefined ? undefined : `the ${UNRELEASED_HEADING} line naming \`${named}\``;
}

function textGrowthVerdict(repository) {
  const base = gitResult(repository.root, ['merge-base', 'HEAD', BASE_REF]).stdout.trim();
  if (base === '') return ['UNRUN', `no merge base with ${BASE_REF} to compare against`];
  const changes = netLines(repository, base);
  const total = changes.reduce((sum, { net }) => sum + net, 0);
  if (total <= 0) return ['PASS', `no net growth in agent and skill markdown since ${BASE_REF}`];
  const grown = changes.filter(({ net }) => net > 0).map(({ file, net }) => `${file} +${net}`).join(', ');
  const proof = caseProof(repository, base) ?? changelogProof(repository, base);
  if (proof !== undefined) return ['PASS', `${grown} proven by ${proof}`];
  return ['FAIL', `${grown} grew with no eval proof: add or update an eval case.yaml, or name an existing case in a new ${UNRELEASED_HEADING} line with its result`];
}

export function checkTextGrowth(report, repository) {
  const [status, detail] = textGrowthVerdict(repository);
  report.result(status, 'text growth', detail);
}
