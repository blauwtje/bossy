import path from 'node:path';
import { readCheckout } from './diff-scope/checkout.mjs';
import { testsOf, typecheckOf } from './diff-scope/commands.mjs';
import { e2eOf, runsAllSpecs } from './diff-scope/e2e.mjs';
import { boundariesOf, CATEGORY_NAMES, holdsBehaviour } from './diff-scope/file-classes.mjs';
import { relatedFiles } from './diff-scope/references.mjs';
import { unique } from './diff-scope/words.mjs';
import { startRoute } from './route-rules.mjs';

const SMALL_DIFF_LINES = 40;
const SMALL_DIFF_FILES = 3;
const COUPLED_MODULES = 3;
const SOLO_CHANGED_LINES = 400;
const RISKS_A_TESTED_SOLO_RUN_MAY_SKIP = ['money'];
const SIMPLIFY_STEPS = [
  'cut duplication, needless complexity and dead paths',
  'split a file or function with two jobs',
  'move reading, writing and showing out of the computing',
  'cap parallel or queued work that the input sizes',
  'make each error name what failed, where and with which input'
].join('; ');
const linesOf = (files, side) => files.reduce((sum, file) => sum + file[side], 0);
const codeOf = (files) => files.filter((file) => ['ui', 'api', 'logic'].includes(file.category) && holdsBehaviour(file));

function simplifyOf(files) {
  const added = linesOf(codeOf(files), 'added');
  return { run: added > SMALL_DIFF_LINES, reason: `${added} added code lines` };
}

function checkerOf(files, boundaries, callers) {
  const read = files.filter(holdsBehaviour);
  const added = linesOf(read, 'added');
  const deleted = linesOf(read, 'deleted');
  const size = `+${added} -${deleted} lines`;
  if (files.length === 0) return { run: false, reason: 'no changes' };
  if (files.every((file) => file.category === 'docs')) return { run: false, reason: 'docs only' };
  if (boundaries.length > 0) return { run: true, reason: `boundary ${boundaries[0].kind} ${boundaries[0].path}` };
  if (files.every((file) => file.status === 'R' && file.added === 0 && file.deleted === 0)) {
    return callers.length === 0 ? { run: false, reason: 'renames only' } : { run: true, reason: 'renames with callers' };
  }
  return { run: added > SMALL_DIFF_LINES || deleted > SMALL_DIFF_LINES, reason: size };
}

function soloSkipOf(code, boundaries, hasProof) {
  const changed = Math.max(linesOf(code, 'added'), linesOf(code, 'deleted'));
  const isRisky = boundaries.some(({ kind }) => !RISKS_A_TESTED_SOLO_RUN_MAY_SKIP.includes(kind));
  if (isRisky || !hasProof || changed > SOLO_CHANGED_LINES) return null;
  return { run: false, reason: `solo, tested, no risk path, ${changed} changed code lines` };
}

function reviewOf(files, boundaries, checker, hasProof, isSolo) {
  if (!checker.run) return checker;
  const code = codeOf(files);
  const soloSkip = isSolo ? soloSkipOf(code, boundaries, hasProof) : null;
  if (soloSkip) return soloSkip;
  const shipped = files.filter((file) => file.category !== 'test' && holdsBehaviour(file));
  const isBig = code.length > SMALL_DIFF_FILES || linesOf(shipped, 'added') + linesOf(shipped, 'deleted') > SMALL_DIFF_LINES;
  const isCoupled = unique(code.map((file) => path.posix.dirname(file.path))).length >= COUPLED_MODULES;
  const traits = [...(isBig ? ['big'] : []), ...(isCoupled ? ['coupled'] : []), ...(hasProof ? [] : ['no-proof'])];
  const [model, effort] = startRoute({ domain: boundaries.length > 0 ? 'security' : 'other', traits }).pair.split('/');
  return { run: true, model, effort, reason: [checker.reason, ...traits].join(', '), files: files.filter((file) => file.category !== 'docs').map((file) => file.path) };
}

export function scopeOf(root, base, { isCommittedOnly, isSolo }) {
  const checkout = readCheckout(root, base, isCommittedOnly);
  const { files } = checkout;
  const wantsSpecs = files.some((file) => file.category === 'ui' || file.category === 'api' || file.category === 'test' || runsAllSpecs(file.path));
  const related = relatedFiles(checkout, wantsSpecs);
  const tests = testsOf(checkout, related.tests);
  const typecheck = typecheckOf(checkout);
  const e2e = e2eOf(checkout, related.specs, related.callers);
  const boundaries = boundariesOf(files);
  const isDocsOnly = files.every((file) => file.category === 'docs');
  const checker = checkerOf(files, boundaries, related.callers);
  return {
    base,
    files: files.map(({ path: file, status, category, added, deleted }) => ({ path: file, status, category, added, deleted })),
    categories: Object.fromEntries(CATEGORY_NAMES.map((name) => [name, files.filter((file) => file.category === name).map((file) => file.path)])),
    boundaries,
    callers: related.callers,
    tests,
    typecheck,
    e2e,
    verify: isDocsOnly ? [] : [...(typecheck ? [typecheck] : []), ...tests.commands, ...(e2e.command ? [e2e.command] : [])],
    review: reviewOf(files, boundaries, checker, tests.files.length > 0 || e2e.specs.length > 0, isSolo),
    checker,
    simplify: simplifyOf(files),
    warnings: checkout.warnings
  };
}

export function textOf(scope) {
  const counts = CATEGORY_NAMES.filter((name) => scope.categories[name].length > 0).map((name) => `${name} ${scope.categories[name].length}`);
  const boundaries = scope.boundaries.map(({ path: file, kind }) => `${kind} ${file}`);
  const callers = scope.callers.length > 0 ? `; callers ${scope.callers.join(' ')}` : '';
  const specs = scope.e2e.specs.length > 0 ? ` ${scope.e2e.specs.join(' ')}` : '';
  return [
    `base ${scope.base}: ${scope.files.length} files${counts.length > 0 ? ` (${counts.join(', ')})` : ''}`,
    `boundaries: ${boundaries.length > 0 ? boundaries.join(', ') : 'none'}`,
    ...(scope.verify.length > 0 ? scope.verify.map((command) => `verify: ${command}`) : ['verify: none']),
    ...(scope.tests.reason ? [`tests: ${scope.tests.reason}`] : []),
    `e2e: ${scope.e2e.specs.length} specs${specs} (${scope.e2e.reason})`,
    scope.review.run ? `review: run ${scope.review.model}/${scope.review.effort} (${scope.review.reason}) ${scope.review.files.join(' ')}${callers}` : `review: skip (${scope.review.reason})`,
    `checker: ${scope.checker.run ? 'run' : 'skip'} (${scope.checker.reason})`,
    scope.simplify.run ? `simplify: yes (${scope.simplify.reason}): inside the diff only, ${SIMPLIFY_STEPS}` : `simplify: no (${scope.simplify.reason})`,
    ...scope.warnings.map((warning) => `warning: ${warning}`),
    ''
  ].join('\n');
}
