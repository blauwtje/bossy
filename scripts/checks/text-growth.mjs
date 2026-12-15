import fs from 'node:fs';
import path from 'node:path';
import { CHANGELOG_FILE, hasHeading, sectionBody, UNRELEASED_HEADING } from '../lib/changelog.mjs';
import { estimate, frontmatter, unquoted } from '../lib/context-weight.mjs';
import { CASE } from './case-origin.mjs';
import { BASE_REF } from './plugin-version.mjs';
import { gitResult } from '#git';

const COUNTED = [':(glob)agents/*.md', ':(glob)skills/**/*.md'];
const ALWAYS_LOADED = /^(?:agents\/[^/]+|skills\/[^/]+\/SKILL)\.md$/;
const LOADED_ROOTS = ['agents', 'skills'];
const REASON_MARK = 'always-loaded:';
const LINE_CHECKED = /^(?:agents\/[^/]+|skills\/.+|\.claude\/[^/]+)\.md$/;
const LINE_ROOTS = [...LOADED_ROOTS, '.claude'];
const LINE_WORD_LIMIT = 40;

const wordCount = (line) => line.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

const nulFields = (repository, args) => gitResult(repository.root, args).stdout.split('\0').filter(Boolean);

const untracked = (repository, pathspecs) => nulFields(repository, ['ls-files', '-z', '--others', '--exclude-standard', '--', ...pathspecs]);

function netWords(repository, base) {
  const tracked = nulFields(repository, ['diff', '--name-only', '--no-renames', '-z', base, '--', ...COUNTED]).map((file) => {
    const now = fs.existsSync(repository.join(file)) ? wordCount(repository.text(repository.join(file))) : 0;
    return { file, net: now - wordCount(textAtBase(repository, base, file)) };
  });
  const added = untracked(repository, COUNTED).map((file) => ({ file, net: wordCount(repository.text(repository.join(file))) }));
  return [...tracked, ...added];
}

function caseProof(repository, base) {
  const changed = nulFields(repository, ['diff', '--name-only', '--no-renames', '--diff-filter=AM', '-z', base]);
  return [...changed, ...untracked(repository, [])].find((file) => CASE.test(file));
}

const unreleasedLines = (changelog) => (hasHeading(changelog, UNRELEASED_HEADING) ? sectionBody(changelog, UNRELEASED_HEADING).split('\n') : []);

const textAtBase = (repository, base, file) => gitResult(repository.root, ['show', `${base}:${file}`]).stdout;

const filesAtBase = (repository, base, roots) => nulFields(repository, ['ls-tree', '-r', '-z', '--name-only', base, '--', ...roots]);

const presentFiles = (repository, roots) => nulFields(repository, ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...roots])
  .filter((file) => fs.existsSync(repository.join(file)));

function addedUnreleasedLines(repository, base) {
  const file = repository.join(CHANGELOG_FILE);
  if (!fs.existsSync(file)) return [];
  const earlier = new Set(unreleasedLines(textAtBase(repository, base, CHANGELOG_FILE)));
  return unreleasedLines(repository.text(file)).filter((line) => !earlier.has(line));
}

function changelogProof(repository, base) {
  const added = addedUnreleasedLines(repository, base);
  const cases = repository.listedFiles((entry) => CASE.test(entry)).map((found) => path.basename(path.dirname(found)));
  const named = cases.find((name) => added.some((line) => line.includes(`\`${name}\``)));
  return named === undefined ? undefined : `the ${UNRELEASED_HEADING} line naming \`${named}\``;
}

function entryTokens(text) {
  const fields = frontmatter(text);
  if (unquoted(fields['disable-model-invocation']) === 'true') return 0;
  return estimate(unquoted(fields.name).length + unquoted(fields.description).length);
}

const loadedTokens = (files, read) => files.filter((file) => ALWAYS_LOADED.test(file)).reduce((sum, file) => sum + entryTokens(read(file)), 0);

function alwaysLoadedVerdict(repository, base) {
  const before = loadedTokens(filesAtBase(repository, base, LOADED_ROOTS), (file) => textAtBase(repository, base, file));
  const after = loadedTokens(presentFiles(repository, LOADED_ROOTS), (file) => repository.text(repository.join(file)));
  const totals = `${before} before, ${after} after (est. tokens)`;
  if (after <= before) return ['PASS', totals];
  if (addedUnreleasedLines(repository, base).some((line) => line.includes(REASON_MARK))) return ['PASS', `${totals}, reason stated in ${UNRELEASED_HEADING}`];
  return ['FAIL', `${totals}: shorten it, or add a new ${UNRELEASED_HEADING} line with "${REASON_MARK} <reason>"`];
}

function textGrowthVerdict(repository, base) {
  const changes = netWords(repository, base);
  const total = changes.reduce((sum, { net }) => sum + net, 0);
  if (total <= 0) return ['PASS', `no net growth in agent and skill markdown since ${BASE_REF}`];
  const grown = changes.filter(({ net }) => net > 0).map(({ file, net }) => `${file} +${net}`).join(', ');
  const proof = caseProof(repository, base) ?? changelogProof(repository, base);
  if (proof !== undefined) return ['PASS', `${grown} proven by ${proof}`];
  return ['FAIL', `${grown} grew with no eval proof: add or update an eval case.yaml, or name an existing case in a new ${UNRELEASED_HEADING} line with its result`];
}

const CODE_FENCE = /^\s*(`{3,}(?=[^`]*$)|~{3,})(.*)$/;

function outsideCodeBlocks(lines) {
  let open = '';
  return lines.map((line) => {
    const [, marker, info] = CODE_FENCE.exec(line) ?? [];
    if (open === '') {
      open = marker ?? '';
      return open === '' ? line : '';
    }
    if (marker?.startsWith(open) && info === '') open = '';
    return '';
  });
}

const INLINE_CODE = /(`+)[^`]*?\1/g;
const LIST_ITEM = /^\s*(?:[-*+]|\d+\.) /;
const LOWERCASE_ITEM = /^\s*(?:[-*+]|\d+\.) +\p{Ll}/u;
const WRAPPED = /^\s+(?![-*+] |\d+\. )\S/;

function outsideFrontmatter(lines) {
  const close = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
  return lines.map((line, index) => (index <= close ? '' : line));
}

const checkedLines = (text) => outsideCodeBlocks(outsideFrontmatter(text.split('\n'))).map((line) => (line.trim().startsWith('|') ? '' : line));

function lineProblems(lines, earlier) {
  return lines.flatMap((line, index) => {
    if (WRAPPED.test(line)) return [[index, 'wrapped']];
    const previous = lines[index - 1] ?? '';
    if (LOWERCASE_ITEM.test(line) && (LIST_ITEM.test(previous) || WRAPPED.test(previous))) return [[index, 'lowercase']];
    const count = wordCount(line.replace(INLINE_CODE, ' '));
    return count < LINE_WORD_LIMIT || earlier.has(line.trim()) ? [] : [[index, `${count} words`]];
  });
}

function lineLengthVerdict(repository, base) {
  const earlierFiles = filesAtBase(repository, base, LINE_ROOTS).filter((file) => LINE_CHECKED.test(file));
  const earlier = new Set(earlierFiles.flatMap((file) => textAtBase(repository, base, file).split('\n').map((line) => line.trim())));
  const present = presentFiles(repository, LINE_ROOTS).filter((file) => LINE_CHECKED.test(file));
  const found = present.flatMap((file) => lineProblems(checkedLines(repository.text(repository.join(file))), earlier).map(([index, reason]) => `${file}:${index + 1} (${reason})`));
  if (found.length === 0) return ['PASS', `no wrapped line, split rule or new line of ${LINE_WORD_LIMIT} words or more`];
  return ['FAIL', `${found.join(', ')}: join a wrapped line onto its rule's line, join a lowercase item to the rule above or start it with a capital, and shorten a line to under ${LINE_WORD_LIMIT} words outside inline code`];
}

export function checkTextGrowth(report, repository) {
  const base = gitResult(repository.root, ['merge-base', 'HEAD', BASE_REF]).stdout.trim();
  for (const [name, verdict] of [['text growth', textGrowthVerdict], ['always-loaded text', alwaysLoadedVerdict], ['line length', lineLengthVerdict]]) {
    const [status, detail] = base === '' ? ['UNRUN', `no merge base with ${BASE_REF} to compare against`] : verdict(repository, base);
    report.result(status, name, detail);
  }
}
