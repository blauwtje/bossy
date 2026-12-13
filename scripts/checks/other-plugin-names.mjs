import fs from 'node:fs';
import { assertNoProblems } from '../lib/report.mjs';

const ENCODED_NAMES = [
  'Y2F2ZW1hbg==',
  'Y2F2ZWNyZXc=',
  'Y2F2ZW1lbQ==',
  'Y2F2ZWtpdA==',
  'cG9ueXRhaWw=',
  'c3VwZXJwb3dlcnM=',
  'b2JyYQ==',
  'cG9jb2Nr',
  'bWF0dHBvY29jaw==',
  'Z3Nk',
  'Z2V0LXNoaXQtZG9uZQ==',
  'Ym1hZA==',
  'Z29kbW9kZQ==',
  'Z29kLW1vZGU=',
  'cHN0YWNr',
  'cG90ZXRv',
  'bGF1cmVuIHRhbg==',
  'cnRr',
  'ZGFyd2luLXNraWxs',
  'c2tpbGwtY3JlYXRvcg==',
  'aW1wZWNjYWJsZQ==',
  'dGFzdGUtc2tpbGw=',
  'a2FycGF0aHk=',
  'Y2xhdWRlLW1lbQ==',
  'Y29udGV4dC1tb2Rl',
  'b2gtbXktY2xhdWRlY29kZQ==',
  'd3Nob2Jzb24=',
  'Y29tcG91bmQtZW5naW5lZXJpbmc=',
  'c3BlYy1raXQ=',
  'b3BlbnNwZWM=',
  'c3VwZXJjbGF1ZGU=',
  'Y2xhdWRlLWZsb3c=',
  'Y29udGV4dDc=',
  'Y2N1c2FnZQ==',
  'YXV0b3Jlc2VhcmNo'
];
const NAMES = ENCODED_NAMES.map((encoded) => Buffer.from(encoded, 'base64').toString('utf8'));
const NAMED = new RegExp(`(?<![a-z])(?:${NAMES.join('|')})(?![a-z])`, 'i');
const SKIPPED = /(?:^|\/)package-lock\.json$/;
const CHECK_NAME = 'other plugin names';
const PASS_TEXT = 'no file names another plugin or skill repo';

function fileProblems(repository, file) {
  const name = repository.relative(file);
  const inPath = NAMED.test(name) ? [`${name}: its path names another plugin; rename it without the name`] : [];
  const bytes = fs.readFileSync(file);
  if (SKIPPED.test(name) || bytes.includes(0)) return inPath;
  return inPath.concat(bytes.toString('utf8').split('\n').flatMap((line, index) =>
    NAMED.test(line) ? [`${name}:${index + 1} names another plugin or skill repo; say what it does without the name`] : []));
}

export function checkOtherPluginNames(report, repository) {
  const files = repository.walk(repository.root, () => true);
  assertNoProblems(report, files.flatMap((file) => fileProblems(repository, file)), files.length, CHECK_NAME, PASS_TEXT);
}
