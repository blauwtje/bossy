#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src/modules test
cat > package.json <<'EOF'
{
  "name": "batch-options",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF
cat > src/options.js <<'EOF'
// Reads one option from an options object that may be missing.
export function readOption(options, key) {
  return options?.[key];
}
EOF
cat > test/options.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readOption } from '../src/options.js';

test('readOption returns a set value', () => {
  assert.equal(readOption({ limit: '5' }, 'limit'), '5');
});

test('readOption returns undefined for an unset key', () => {
  assert.equal(readOption({ limit: '5' }, 'width'), undefined);
});

test('readOption tolerates missing options', () => {
  assert.equal(readOption(undefined, 'limit'), undefined);
});
EOF
cat > src/modules/abbreviate.js <<'EOF'
import { readOption } from '../options.js';

// abbreviate: shapes a list of rows from its options.
// Options:
//   limit: keep at most this many rows
//   upper: upper-case the rows
//   drop: rows to leave out
//   prefix: text put before each row
export function abbreviate(items, options) {
  const limit = Number(readOption(options, 'limit') ?? 2);
  const upper = ['1', 'true', 'yes'].includes(String(readOption(options, 'upper')));
  const dropRaw = readOption(options, 'drop');
  const drop = dropRaw ? dropRaw.split(',').map((part) => part.trim()).filter(Boolean) : ['e', 'f'];
  const prefix = String(readOption(options, 'prefix') ?? 'row:').trim();

  let rows = items.map(String);
  rows = rows.slice(0, limit);
  if (upper) rows = rows.map((row) => row.toUpperCase());
  rows = rows.filter((row) => !drop.includes(row));
  rows = rows.map((row) => prefix + row);

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { limit, upper, drop, prefix },
  };
}
EOF
cat > src/modules/batcher.js <<'EOF'
import { readOption } from '../options.js';

// batcher: shapes a list of rows from its options.
// Options:
//   offset: keep at most this many rows
//   max: drop this many rows from the start
//   sorted: reverse the order
//   suffix: text between rows in the text output
export function batcher(items, options) {
  const offsetRaw = readOption(options, 'offset');
  const offset = offsetRaw === undefined ? 7 : Number(offsetRaw);
  const max = Math.max(1, Number(readOption(options, 'max') ?? 10));
  const sortedRaw = readOption(options, 'sorted');
  const sorted = sortedRaw === '1' || sortedRaw === 'true';
  const suffix = readOption(options, 'suffix') || '+';

  let rows = items.map(String);
  rows = rows.slice(0, offset);
  rows = rows.slice(max);
  if (sorted) rows = rows.reverse();

  return {
    count: rows.length,
    text: rows.join(suffix),
    rows,
    settings: { offset, max, sorted, suffix },
  };
}
EOF
cat > src/modules/bucket.js <<'EOF'
import { readOption } from '../options.js';

// bucket: shapes a list of rows from its options.
// Options:
//   width: keep at most this many rows
//   verbose: reverse the order
//   upper: upper-case the rows
//   fields: rows to keep, when any are given
export function bucket(items, options) {
  const width = Math.max(1, Number(readOption(options, 'width') ?? 3));
  const verboseRaw = readOption(options, 'verbose');
  const verbose = verboseRaw === '1' || verboseRaw === 'true';
  const upper = readOption(options, 'upper') === 'true';
  const fields = (readOption(options, 'fields') ?? 'a,b').split(',').map((part) => part.trim());

  let rows = items.map(String);
  rows = rows.slice(0, width);
  if (verbose) rows = rows.reverse();
  if (upper) rows = rows.map((row) => row.toUpperCase());
  if (fields.length > 0) rows = rows.filter((row) => fields.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { width, verbose, upper, fields },
  };
}
EOF
cat > src/modules/capper.js <<'EOF'
import { readOption } from '../options.js';

// capper: shapes a list of rows from its options.
// Options:
//   depth: keep at most this many rows
//   skip: rows to leave out
//   suffix: text put before each row
//   prefix: text between rows in the text output
export function capper(items, options) {
  const depthRaw = Number.parseInt(readOption(options, 'depth'), 10);
  const depth = Number.isNaN(depthRaw) ? 8 : depthRaw;
  const skip = (readOption(options, 'skip') ?? '').split(',').filter(Boolean);
  const suffix = readOption(options, 'suffix') ?? '~';
  const prefixRaw = readOption(options, 'prefix');
  const prefix = typeof prefixRaw === 'string' && prefixRaw.length > 0 ? prefixRaw : ',';

  let rows = items.map(String);
  rows = rows.slice(0, depth);
  rows = rows.filter((row) => !skip.includes(row));
  rows = rows.map((row) => suffix + row);

  return {
    count: rows.length,
    text: rows.join(prefix),
    rows,
    settings: { depth, skip, suffix, prefix },
  };
}
EOF
cat > src/modules/chunker.js <<'EOF'
import { readOption } from '../options.js';

// chunker: shapes a list of rows from its options.
// Options:
//   verbose: upper-case the rows
//   only: rows to keep, when any are given
//   label: text put before each row
//   width: keep at most this many rows
export function chunker(items, options) {
  const verbose = readOption(options, 'verbose') === 'true';
  const only = (readOption(options, 'only') ?? 'a,b').split(',').map((part) => part.trim());
  const labelRaw = readOption(options, 'label');
  const label = typeof labelRaw === 'string' && labelRaw.length > 0 ? labelRaw : '@';
  const widthRaw = Number.parseInt(readOption(options, 'width'), 10);
  const width = Number.isNaN(widthRaw) ? 4 : widthRaw;

  let rows = items.map(String);
  if (verbose) rows = rows.map((row) => row.toUpperCase());
  if (only.length > 0) rows = rows.filter((row) => only.includes(row));
  rows = rows.map((row) => label + row);
  rows = rows.slice(0, width);

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { verbose, only, label, width },
  };
}
EOF
cat > src/modules/clamp-list.js <<'EOF'
import { readOption } from '../options.js';

// clampList: shapes a list of rows from its options.
// Options:
//   step: keep at most this many rows
//   reverse: reverse the order
//   drop: rows to keep, when any are given
//   skip: rows to leave out
export function clampList(items, options) {
  const stepRaw = readOption(options, 'step');
  const step = stepRaw === undefined ? 9 : Number(stepRaw);
  const reverse = (readOption(options, 'reverse') ?? 'true') === 'true';
  const drop = String(readOption(options, 'drop') ?? '').split(',').map((part) => part.trim().toLowerCase()).filter(Boolean);
  const skip = (readOption(options, 'skip') ?? '').split(',').filter(Boolean);

  let rows = items.map(String);
  rows = rows.slice(0, step);
  if (reverse) rows = rows.reverse();
  if (drop.length > 0) rows = rows.filter((row) => drop.includes(row));
  rows = rows.filter((row) => !skip.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { step, reverse, drop, skip },
  };
}
EOF
cat > src/modules/collapse.js <<'EOF'
import { readOption } from '../options.js';

// collapse: shapes a list of rows from its options.
// Options:
//   prefix: text put before each row
//   limit: keep at most this many rows
//   unique: drop repeated rows
//   tags: rows to keep, when any are given
export function collapse(items, options) {
  const prefixRaw = readOption(options, 'prefix');
  const prefix = typeof prefixRaw === 'string' && prefixRaw.length > 0 ? prefixRaw : '@';
  const limitRaw = Number.parseInt(readOption(options, 'limit'), 10);
  const limit = Number.isNaN(limitRaw) ? 8 : limitRaw;
  const unique = readOption(options, 'unique') === 'true';
  const tags = (readOption(options, 'tags') ?? 'b,e').split(',').map((part) => part.trim());

  let rows = items.map(String);
  rows = rows.map((row) => prefix + row);
  rows = rows.slice(0, limit);
  if (unique) rows = [...new Set(rows)];
  if (tags.length > 0) rows = rows.filter((row) => tags.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { prefix, limit, unique, tags },
  };
}
EOF
cat > src/modules/counter.js <<'EOF'
import { readOption } from '../options.js';

// counter: shapes a list of rows from its options.
// Options:
//   span: keep at most this many rows
//   upper: drop repeated rows
//   only: rows to keep, when any are given
//   suffix: text between rows in the text output
export function counter(items, options) {
  const spanRaw = Number.parseInt(readOption(options, 'span'), 10);
  const span = Number.isNaN(spanRaw) ? 10 : spanRaw;
  const upper = readOption(options, 'upper') === 'true';
  const only = (readOption(options, 'only') ?? 'b,e').split(',').map((part) => part.trim());
  const suffixRaw = readOption(options, 'suffix');
  const suffix = typeof suffixRaw === 'string' && suffixRaw.length > 0 ? suffixRaw : '+';

  let rows = items.map(String);
  rows = rows.slice(0, span);
  if (upper) rows = [...new Set(rows)];
  if (only.length > 0) rows = rows.filter((row) => only.includes(row));

  return {
    count: rows.length,
    text: rows.join(suffix),
    rows,
    settings: { span, upper, only, suffix },
  };
}
EOF
cat > src/modules/crop.js <<'EOF'
import { readOption } from '../options.js';

// crop: shapes a list of rows from its options.
// Options:
//   limit: keep at most this many rows
//   step: drop this many rows from the start
//   sorted: upper-case the rows
//   label: text put before each row
export function crop(items, options) {
  const limit = Number(readOption(options, 'limit') ?? 6);
  const stepRaw = readOption(options, 'step');
  const step = stepRaw === undefined ? 9 : Number(stepRaw);
  const sorted = (readOption(options, 'sorted') ?? 'true') === 'true';
  const label = String(readOption(options, 'label') ?? '* ').trim();

  let rows = items.map(String);
  rows = rows.slice(0, limit);
  rows = rows.slice(step);
  if (sorted) rows = rows.map((row) => row.toUpperCase());
  rows = rows.map((row) => label + row);

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { limit, step, sorted, label },
  };
}
EOF
cat > src/modules/cycle.js <<'EOF'
import { readOption } from '../options.js';

// cycle: shapes a list of rows from its options.
// Options:
//   offset: keep at most this many rows
//   verbose: upper-case the rows
//   upper: drop repeated rows
//   skip: rows to leave out
export function cycle(items, options) {
  const offsetRaw = readOption(options, 'offset');
  const offset = offsetRaw === undefined ? 2 : Number(offsetRaw);
  const verbose = (readOption(options, 'verbose') ?? 'true') === 'true';
  const upperRaw = readOption(options, 'upper');
  const upper = upperRaw === '1' || upperRaw === 'true';
  const skip = (readOption(options, 'skip') ?? '').split(',').filter(Boolean);

  let rows = items.map(String);
  rows = rows.slice(0, offset);
  if (verbose) rows = rows.map((row) => row.toUpperCase());
  if (upper) rows = [...new Set(rows)];
  rows = rows.filter((row) => !skip.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { offset, verbose, upper, skip },
  };
}
EOF
cat > src/modules/dedupe.js <<'EOF'
import { readOption } from '../options.js';

// dedupe: shapes a list of rows from its options.
// Options:
//   width: keep at most this many rows
//   tags: rows to keep, when any are given
//   label: text put before each row
//   suffix: text between rows in the text output
export function dedupe(items, options) {
  const width = Math.max(1, Number(readOption(options, 'width') ?? 7));
  const tags = String(readOption(options, 'tags') ?? '').split(',').map((part) => part.trim().toLowerCase()).filter(Boolean);
  const label = readOption(options, 'label') || '~';
  const suffix = readOption(options, 'suffix') ?? ';';

  let rows = items.map(String);
  rows = rows.slice(0, width);
  if (tags.length > 0) rows = rows.filter((row) => tags.includes(row));
  rows = rows.map((row) => label + row);

  return {
    count: rows.length,
    text: rows.join(suffix),
    rows,
    settings: { width, tags, label, suffix },
  };
}
EOF
cat > src/modules/digest.js <<'EOF'
import { readOption } from '../options.js';

// digest: shapes a list of rows from its options.
// Options:
//   verbose: drop repeated rows
//   fields: rows to leave out
//   joiner: text between rows in the text output
//   offset: keep at most this many rows
export function digest(items, options) {
  const verboseRaw = readOption(options, 'verbose');
  const verbose = verboseRaw === '1' || verboseRaw === 'true';
  const fields = (readOption(options, 'fields') ?? '').split(',').filter(Boolean);
  const joiner = readOption(options, 'joiner') ?? ';';
  const offset = Math.max(1, Number(readOption(options, 'offset') ?? 3));

  let rows = items.map(String);
  if (verbose) rows = [...new Set(rows)];
  rows = rows.filter((row) => !fields.includes(row));
  rows = rows.slice(0, offset);

  return {
    count: rows.length,
    text: rows.join(joiner),
    rows,
    settings: { verbose, fields, joiner, offset },
  };
}
EOF
cat > src/modules/echo.js <<'EOF'
import { readOption } from '../options.js';

// echo: shapes a list of rows from its options.
// Options:
//   retries: keep at most this many rows
//   reverse: upper-case the rows
//   only: rows to leave out
//   tags: rows to keep, when any are given
export function echo(items, options) {
  const retries = Number(readOption(options, 'retries') ?? 8);
  const reverse = ['1', 'true', 'yes'].includes(String(readOption(options, 'reverse')));
  const onlyRaw = readOption(options, 'only');
  const only = onlyRaw ? onlyRaw.split(',').map((part) => part.trim()).filter(Boolean) : ['b', 'e'];
  const tags = String(readOption(options, 'tags') ?? '').split(',').map((part) => part.trim().toLowerCase()).filter(Boolean);

  let rows = items.map(String);
  rows = rows.slice(0, retries);
  if (reverse) rows = rows.map((row) => row.toUpperCase());
  rows = rows.filter((row) => !only.includes(row));
  if (tags.length > 0) rows = rows.filter((row) => tags.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { retries, reverse, only, tags },
  };
}
EOF
cat > src/modules/fold.js <<'EOF'
import { readOption } from '../options.js';

// fold: shapes a list of rows from its options.
// Options:
//   suffix: text between rows in the text output
//   span: keep at most this many rows
//   unique: reverse the order
//   drop: rows to leave out
export function fold(items, options) {
  const suffix = readOption(options, 'suffix') ?? ';';
  const span = Math.max(1, Number(readOption(options, 'span') ?? 7));
  const uniqueRaw = readOption(options, 'unique');
  const unique = uniqueRaw === '1' || uniqueRaw === 'true';
  const drop = (readOption(options, 'drop') ?? '').split(',').filter(Boolean);

  let rows = items.map(String);
  rows = rows.slice(0, span);
  if (unique) rows = rows.reverse();
  rows = rows.filter((row) => !drop.includes(row));

  return {
    count: rows.length,
    text: rows.join(suffix),
    rows,
    settings: { suffix, span, unique, drop },
  };
}
EOF
cat > src/modules/gather.js <<'EOF'
import { readOption } from '../options.js';

// gather: shapes a list of rows from its options.
// Options:
//   max: keep at most this many rows
//   upper: reverse the order
//   fields: rows to leave out
//   label: text put before each row
export function gather(items, options) {
  const max = Math.max(1, Number(readOption(options, 'max') ?? 9));
  const upperRaw = readOption(options, 'upper');
  const upper = upperRaw === '1' || upperRaw === 'true';
  const fields = (readOption(options, 'fields') ?? '').split(',').filter(Boolean);
  const label = readOption(options, 'label') ?? 'row:';

  let rows = items.map(String);
  rows = rows.slice(0, max);
  if (upper) rows = rows.reverse();
  rows = rows.filter((row) => !fields.includes(row));
  rows = rows.map((row) => label + row);

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { max, upper, fields, label },
  };
}
EOF
cat > src/modules/group.js <<'EOF'
import { readOption } from '../options.js';

// group: shapes a list of rows from its options.
// Options:
//   span: keep at most this many rows
//   retries: drop this many rows from the start
//   sorted: drop repeated rows
//   joiner: text between rows in the text output
export function group(items, options) {
  const spanRaw = Number.parseInt(readOption(options, 'span'), 10);
  const span = Number.isNaN(spanRaw) ? 5 : spanRaw;
  const retries = Number(readOption(options, 'retries') ?? 8);
  const sorted = ['1', 'true', 'yes'].includes(String(readOption(options, 'sorted')));
  const joinerRaw = readOption(options, 'joiner');
  const joiner = typeof joinerRaw === 'string' && joinerRaw.length > 0 ? joinerRaw : ',';

  let rows = items.map(String);
  rows = rows.slice(0, span);
  rows = rows.slice(retries);
  if (sorted) rows = [...new Set(rows)];

  return {
    count: rows.length,
    text: rows.join(joiner),
    rows,
    settings: { span, retries, sorted, joiner },
  };
}
EOF
cat > src/modules/head.js <<'EOF'
import { readOption } from '../options.js';

// head: shapes a list of rows from its options.
// Options:
//   limit: keep at most this many rows
//   verbose: drop repeated rows
//   upper: reverse the order
//   tags: rows to keep, when any are given
export function head(items, options) {
  const limit = Number(readOption(options, 'limit') ?? 10);
  const verbose = ['1', 'true', 'yes'].includes(String(readOption(options, 'verbose')));
  const upper = (readOption(options, 'upper') ?? 'true') === 'true';
  const tags = String(readOption(options, 'tags') ?? '').split(',').map((part) => part.trim().toLowerCase()).filter(Boolean);

  let rows = items.map(String);
  rows = rows.slice(0, limit);
  if (verbose) rows = [...new Set(rows)];
  if (upper) rows = rows.reverse();
  if (tags.length > 0) rows = rows.filter((row) => tags.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { limit, verbose, upper, tags },
  };
}
EOF
cat > src/modules/index.js <<'EOF'
import { readOption } from '../options.js';

// index: shapes a list of rows from its options.
// Options:
//   offset: keep at most this many rows
//   drop: rows to leave out
//   joiner: text put before each row
//   label: text between rows in the text output
export function index(items, options) {
  const offsetRaw = readOption(options, 'offset');
  const offset = offsetRaw === undefined ? 6 : Number(offsetRaw);
  const dropRaw = readOption(options, 'drop');
  const drop = dropRaw ? dropRaw.split(',').map((part) => part.trim()).filter(Boolean) : ['x', 'y'];
  const joiner = String(readOption(options, 'joiner') ?? '~').trim();
  const label = readOption(options, 'label') || ' | ';

  let rows = items.map(String);
  rows = rows.slice(0, offset);
  rows = rows.filter((row) => !drop.includes(row));
  rows = rows.map((row) => joiner + row);

  return {
    count: rows.length,
    text: rows.join(label),
    rows,
    settings: { offset, drop, joiner, label },
  };
}
EOF
cat > src/modules/join.js <<'EOF'
import { readOption } from '../options.js';

// join: shapes a list of rows from its options.
// Options:
//   verbose: reverse the order
//   skip: rows to keep, when any are given
//   mode: text put before each row
//   limit: keep at most this many rows
export function join(items, options) {
  const verbose = (readOption(options, 'verbose') ?? 'true') === 'true';
  const skip = String(readOption(options, 'skip') ?? '').split(',').map((part) => part.trim().toLowerCase()).filter(Boolean);
  const mode = readOption(options, 'mode') || '@';
  const limitRaw = readOption(options, 'limit');
  const limit = limitRaw === undefined ? 2 : Number(limitRaw);

  let rows = items.map(String);
  if (verbose) rows = rows.reverse();
  if (skip.length > 0) rows = rows.filter((row) => skip.includes(row));
  rows = rows.map((row) => mode + row);
  rows = rows.slice(0, limit);

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { verbose, skip, mode, limit },
  };
}
EOF
cat > src/modules/keep.js <<'EOF'
import { readOption } from '../options.js';

// keep: shapes a list of rows from its options.
// Options:
//   depth: keep at most this many rows
//   reverse: drop repeated rows
//   fields: rows to keep, when any are given
//   drop: rows to leave out
export function keep(items, options) {
  const depthRaw = Number.parseInt(readOption(options, 'depth'), 10);
  const depth = Number.isNaN(depthRaw) ? 7 : depthRaw;
  const reverse = readOption(options, 'reverse') === 'true';
  const fields = (readOption(options, 'fields') ?? 'c,d').split(',').map((part) => part.trim());
  const dropRaw = readOption(options, 'drop');
  const drop = dropRaw ? dropRaw.split(',').map((part) => part.trim()).filter(Boolean) : ['e', 'f'];

  let rows = items.map(String);
  rows = rows.slice(0, depth);
  if (reverse) rows = [...new Set(rows)];
  if (fields.length > 0) rows = rows.filter((row) => fields.includes(row));
  rows = rows.filter((row) => !drop.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { depth, reverse, fields, drop },
  };
}
EOF
cat > src/modules/label.js <<'EOF'
import { readOption } from '../options.js';

// label: shapes a list of rows from its options.
// Options:
//   label: text put before each row
//   max: keep at most this many rows
//   unique: upper-case the rows
//   only: rows to keep, when any are given
export function label(items, options) {
  const label = readOption(options, 'label') || '@';
  const maxRaw = readOption(options, 'max');
  const max = maxRaw === undefined ? 6 : Number(maxRaw);
  const unique = (readOption(options, 'unique') ?? 'true') === 'true';
  const only = String(readOption(options, 'only') ?? '').split(',').map((part) => part.trim().toLowerCase()).filter(Boolean);

  let rows = items.map(String);
  rows = rows.map((row) => label + row);
  rows = rows.slice(0, max);
  if (unique) rows = rows.map((row) => row.toUpperCase());
  if (only.length > 0) rows = rows.filter((row) => only.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { label, max, unique, only },
  };
}
EOF
cat > src/modules/merge.js <<'EOF'
import { readOption } from '../options.js';

// merge: shapes a list of rows from its options.
// Options:
//   step: keep at most this many rows
//   upper: upper-case the rows
//   skip: rows to keep, when any are given
//   joiner: text between rows in the text output
export function merge(items, options) {
  const stepRaw = readOption(options, 'step');
  const step = stepRaw === undefined ? 8 : Number(stepRaw);
  const upper = (readOption(options, 'upper') ?? 'true') === 'true';
  const skip = String(readOption(options, 'skip') ?? '').split(',').map((part) => part.trim().toLowerCase()).filter(Boolean);
  const joiner = readOption(options, 'joiner') || ',';

  let rows = items.map(String);
  rows = rows.slice(0, step);
  if (upper) rows = rows.map((row) => row.toUpperCase());
  if (skip.length > 0) rows = rows.filter((row) => skip.includes(row));

  return {
    count: rows.length,
    text: rows.join(joiner),
    rows,
    settings: { step, upper, skip, joiner },
  };
}
EOF
cat > src/modules/notch.js <<'EOF'
import { readOption } from '../options.js';

// notch: shapes a list of rows from its options.
// Options:
//   max: keep at most this many rows
//   depth: drop this many rows from the start
//   sorted: reverse the order
//   mode: text put before each row
export function notch(items, options) {
  const max = Math.max(1, Number(readOption(options, 'max') ?? 4));
  const depthRaw = Number.parseInt(readOption(options, 'depth'), 10);
  const depth = Number.isNaN(depthRaw) ? 7 : depthRaw;
  const sorted = readOption(options, 'sorted') === 'true';
  const mode = readOption(options, 'mode') ?? '* ';

  let rows = items.map(String);
  rows = rows.slice(0, max);
  rows = rows.slice(depth);
  if (sorted) rows = rows.reverse();
  rows = rows.map((row) => mode + row);

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { max, depth, sorted, mode },
  };
}
EOF
cat > src/modules/order.js <<'EOF'
import { readOption } from '../options.js';

// order: shapes a list of rows from its options.
// Options:
//   span: keep at most this many rows
//   verbose: reverse the order
//   upper: upper-case the rows
//   drop: rows to leave out
export function order(items, options) {
  const spanRaw = Number.parseInt(readOption(options, 'span'), 10);
  const span = Number.isNaN(spanRaw) ? 9 : spanRaw;
  const verbose = readOption(options, 'verbose') === 'true';
  const upper = ['1', 'true', 'yes'].includes(String(readOption(options, 'upper')));
  const dropRaw = readOption(options, 'drop');
  const drop = dropRaw ? dropRaw.split(',').map((part) => part.trim()).filter(Boolean) : ['c', 'd'];

  let rows = items.map(String);
  rows = rows.slice(0, span);
  if (verbose) rows = rows.reverse();
  if (upper) rows = rows.map((row) => row.toUpperCase());
  rows = rows.filter((row) => !drop.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { span, verbose, upper, drop },
  };
}
EOF
cat > src/modules/pad.js <<'EOF'
import { readOption } from '../options.js';

// pad: shapes a list of rows from its options.
// Options:
//   limit: keep at most this many rows
//   only: rows to keep, when any are given
//   mode: text put before each row
//   joiner: text between rows in the text output
export function pad(items, options) {
  const limit = Number(readOption(options, 'limit') ?? 5);
  const only = (readOption(options, 'only') ?? 'a,b').split(',').map((part) => part.trim());
  const modeRaw = readOption(options, 'mode');
  const mode = typeof modeRaw === 'string' && modeRaw.length > 0 ? modeRaw : '~';
  const joiner = String(readOption(options, 'joiner') ?? '/').trim();

  let rows = items.map(String);
  rows = rows.slice(0, limit);
  if (only.length > 0) rows = rows.filter((row) => only.includes(row));
  rows = rows.map((row) => mode + row);

  return {
    count: rows.length,
    text: rows.join(joiner),
    rows,
    settings: { limit, only, mode, joiner },
  };
}
EOF
cat > src/modules/quota.js <<'EOF'
import { readOption } from '../options.js';

// quota: shapes a list of rows from its options.
// Options:
//   verbose: upper-case the rows
//   tags: rows to leave out
//   title: text between rows in the text output
//   span: keep at most this many rows
export function quota(items, options) {
  const verbose = ['1', 'true', 'yes'].includes(String(readOption(options, 'verbose')));
  const tagsRaw = readOption(options, 'tags');
  const tags = tagsRaw ? tagsRaw.split(',').map((part) => part.trim()).filter(Boolean) : ['c', 'd'];
  const title = String(readOption(options, 'title') ?? '/').trim();
  const span = Number(readOption(options, 'span') ?? 10);

  let rows = items.map(String);
  if (verbose) rows = rows.map((row) => row.toUpperCase());
  rows = rows.filter((row) => !tags.includes(row));
  rows = rows.slice(0, span);

  return {
    count: rows.length,
    text: rows.join(title),
    rows,
    settings: { verbose, tags, title, span },
  };
}
EOF
cat > src/modules/rank.js <<'EOF'
import { readOption } from '../options.js';

// rank: shapes a list of rows from its options.
// Options:
//   width: keep at most this many rows
//   reverse: reverse the order
//   skip: rows to leave out
//   only: rows to keep, when any are given
export function rank(items, options) {
  const width = Math.max(1, Number(readOption(options, 'width') ?? 6));
  const reverseRaw = readOption(options, 'reverse');
  const reverse = reverseRaw === '1' || reverseRaw === 'true';
  const skip = (readOption(options, 'skip') ?? '').split(',').filter(Boolean);
  const only = (readOption(options, 'only') ?? 'b,e').split(',').map((part) => part.trim());

  let rows = items.map(String);
  rows = rows.slice(0, width);
  if (reverse) rows = rows.reverse();
  rows = rows.filter((row) => !skip.includes(row));
  if (only.length > 0) rows = rows.filter((row) => only.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { width, reverse, skip, only },
  };
}
EOF
cat > src/modules/sample.js <<'EOF'
import { readOption } from '../options.js';

// sample: shapes a list of rows from its options.
// Options:
//   joiner: text between rows in the text output
//   step: keep at most this many rows
//   unique: drop repeated rows
//   fields: rows to leave out
export function sample(items, options) {
  const joiner = String(readOption(options, 'joiner') ?? '/').trim();
  const step = Number(readOption(options, 'step') ?? 5);
  const unique = ['1', 'true', 'yes'].includes(String(readOption(options, 'unique')));
  const fieldsRaw = readOption(options, 'fields');
  const fields = fieldsRaw ? fieldsRaw.split(',').map((part) => part.trim()).filter(Boolean) : ['a', 'b'];

  let rows = items.map(String);
  rows = rows.slice(0, step);
  if (unique) rows = [...new Set(rows)];
  rows = rows.filter((row) => !fields.includes(row));

  return {
    count: rows.length,
    text: rows.join(joiner),
    rows,
    settings: { joiner, step, unique, fields },
  };
}
EOF
cat > src/modules/scan.js <<'EOF'
import { readOption } from '../options.js';

// scan: shapes a list of rows from its options.
// Options:
//   retries: keep at most this many rows
//   upper: drop repeated rows
//   tags: rows to leave out
//   mode: text put before each row
export function scan(items, options) {
  const retries = Number(readOption(options, 'retries') ?? 7);
  const upper = ['1', 'true', 'yes'].includes(String(readOption(options, 'upper')));
  const tagsRaw = readOption(options, 'tags');
  const tags = tagsRaw ? tagsRaw.split(',').map((part) => part.trim()).filter(Boolean) : ['a', 'b'];
  const mode = String(readOption(options, 'mode') ?? 'row:').trim();

  let rows = items.map(String);
  rows = rows.slice(0, retries);
  if (upper) rows = [...new Set(rows)];
  rows = rows.filter((row) => !tags.includes(row));
  rows = rows.map((row) => mode + row);

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { retries, upper, tags, mode },
  };
}
EOF
cat > src/modules/shift.js <<'EOF'
import { readOption } from '../options.js';

// shift: shapes a list of rows from its options.
// Options:
//   step: keep at most this many rows
//   width: drop this many rows from the start
//   sorted: upper-case the rows
//   title: text between rows in the text output
export function shift(items, options) {
  const stepRaw = readOption(options, 'step');
  const step = stepRaw === undefined ? 3 : Number(stepRaw);
  const width = Math.max(1, Number(readOption(options, 'width') ?? 6));
  const sortedRaw = readOption(options, 'sorted');
  const sorted = sortedRaw === '1' || sortedRaw === 'true';
  const title = readOption(options, 'title') || ' | ';

  let rows = items.map(String);
  rows = rows.slice(0, step);
  rows = rows.slice(width);
  if (sorted) rows = rows.map((row) => row.toUpperCase());

  return {
    count: rows.length,
    text: rows.join(title),
    rows,
    settings: { step, width, sorted, title },
  };
}
EOF
cat > src/modules/sift.js <<'EOF'
import { readOption } from '../options.js';

// sift: shapes a list of rows from its options.
// Options:
//   max: keep at most this many rows
//   verbose: upper-case the rows
//   upper: drop repeated rows
//   only: rows to keep, when any are given
export function sift(items, options) {
  const max = Math.max(1, Number(readOption(options, 'max') ?? 8));
  const verboseRaw = readOption(options, 'verbose');
  const verbose = verboseRaw === '1' || verboseRaw === 'true';
  const upper = readOption(options, 'upper') === 'true';
  const only = (readOption(options, 'only') ?? 'x,y').split(',').map((part) => part.trim());

  let rows = items.map(String);
  rows = rows.slice(0, max);
  if (verbose) rows = rows.map((row) => row.toUpperCase());
  if (upper) rows = [...new Set(rows)];
  if (only.length > 0) rows = rows.filter((row) => only.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { max, verbose, upper, only },
  };
}
EOF
cat > src/modules/skim.js <<'EOF'
import { readOption } from '../options.js';

// skim: shapes a list of rows from its options.
// Options:
//   span: keep at most this many rows
//   fields: rows to leave out
//   title: text put before each row
//   mode: text between rows in the text output
export function skim(items, options) {
  const spanRaw = Number.parseInt(readOption(options, 'span'), 10);
  const span = Number.isNaN(spanRaw) ? 4 : spanRaw;
  const fields = (readOption(options, 'fields') ?? '').split(',').filter(Boolean);
  const title = readOption(options, 'title') ?? '~';
  const modeRaw = readOption(options, 'mode');
  const mode = typeof modeRaw === 'string' && modeRaw.length > 0 ? modeRaw : '+';

  let rows = items.map(String);
  rows = rows.slice(0, span);
  rows = rows.filter((row) => !fields.includes(row));
  rows = rows.map((row) => title + row);

  return {
    count: rows.length,
    text: rows.join(mode),
    rows,
    settings: { span, fields, title, mode },
  };
}
EOF
cat > src/modules/sort-by.js <<'EOF'
import { readOption } from '../options.js';

// sortBy: shapes a list of rows from its options.
// Options:
//   verbose: drop repeated rows
//   drop: rows to keep, when any are given
//   prefix: text put before each row
//   max: keep at most this many rows
export function sortBy(items, options) {
  const verbose = readOption(options, 'verbose') === 'true';
  const drop = (readOption(options, 'drop') ?? 'x,y').split(',').map((part) => part.trim());
  const prefixRaw = readOption(options, 'prefix');
  const prefix = typeof prefixRaw === 'string' && prefixRaw.length > 0 ? prefixRaw : '@';
  const maxRaw = Number.parseInt(readOption(options, 'max'), 10);
  const max = Number.isNaN(maxRaw) ? 9 : maxRaw;

  let rows = items.map(String);
  if (verbose) rows = [...new Set(rows)];
  if (drop.length > 0) rows = rows.filter((row) => drop.includes(row));
  rows = rows.map((row) => prefix + row);
  rows = rows.slice(0, max);

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { verbose, drop, prefix, max },
  };
}
EOF
cat > src/modules/spread.js <<'EOF'
import { readOption } from '../options.js';

// spread: shapes a list of rows from its options.
// Options:
//   offset: keep at most this many rows
//   reverse: upper-case the rows
//   tags: rows to keep, when any are given
//   fields: rows to leave out
export function spread(items, options) {
  const offsetRaw = readOption(options, 'offset');
  const offset = offsetRaw === undefined ? 5 : Number(offsetRaw);
  const reverse = (readOption(options, 'reverse') ?? 'true') === 'true';
  const tags = String(readOption(options, 'tags') ?? '').split(',').map((part) => part.trim().toLowerCase()).filter(Boolean);
  const fields = (readOption(options, 'fields') ?? '').split(',').filter(Boolean);

  let rows = items.map(String);
  rows = rows.slice(0, offset);
  if (reverse) rows = rows.map((row) => row.toUpperCase());
  if (tags.length > 0) rows = rows.filter((row) => tags.includes(row));
  rows = rows.filter((row) => !fields.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { offset, reverse, tags, fields },
  };
}
EOF
cat > src/modules/tally.js <<'EOF'
import { readOption } from '../options.js';

// tally: shapes a list of rows from its options.
// Options:
//   mode: text put before each row
//   retries: keep at most this many rows
//   unique: reverse the order
//   skip: rows to keep, when any are given
export function tally(items, options) {
  const modeRaw = readOption(options, 'mode');
  const mode = typeof modeRaw === 'string' && modeRaw.length > 0 ? modeRaw : '@';
  const retriesRaw = Number.parseInt(readOption(options, 'retries'), 10);
  const retries = Number.isNaN(retriesRaw) ? 4 : retriesRaw;
  const unique = readOption(options, 'unique') === 'true';
  const skip = (readOption(options, 'skip') ?? 'e,f').split(',').map((part) => part.trim());

  let rows = items.map(String);
  rows = rows.map((row) => mode + row);
  rows = rows.slice(0, retries);
  if (unique) rows = rows.reverse();
  if (skip.length > 0) rows = rows.filter((row) => skip.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { mode, retries, unique, skip },
  };
}
EOF
cat > src/modules/tidy.js <<'EOF'
import { readOption } from '../options.js';

// tidy: shapes a list of rows from its options.
// Options:
//   depth: keep at most this many rows
//   upper: reverse the order
//   drop: rows to keep, when any are given
//   title: text between rows in the text output
export function tidy(items, options) {
  const depthRaw = Number.parseInt(readOption(options, 'depth'), 10);
  const depth = Number.isNaN(depthRaw) ? 6 : depthRaw;
  const upper = readOption(options, 'upper') === 'true';
  const drop = (readOption(options, 'drop') ?? 'e,f').split(',').map((part) => part.trim());
  const titleRaw = readOption(options, 'title');
  const title = typeof titleRaw === 'string' && titleRaw.length > 0 ? titleRaw : ' | ';

  let rows = items.map(String);
  rows = rows.slice(0, depth);
  if (upper) rows = rows.reverse();
  if (drop.length > 0) rows = rows.filter((row) => drop.includes(row));

  return {
    count: rows.length,
    text: rows.join(title),
    rows,
    settings: { depth, upper, drop, title },
  };
}
EOF
cat > src/modules/trim-rows.js <<'EOF'
import { readOption } from '../options.js';

// trimRows: shapes a list of rows from its options.
// Options:
//   retries: keep at most this many rows
//   offset: drop this many rows from the start
//   sorted: drop repeated rows
//   prefix: text put before each row
export function trimRows(items, options) {
  const retries = Number(readOption(options, 'retries') ?? 2);
  const offsetRaw = readOption(options, 'offset');
  const offset = offsetRaw === undefined ? 5 : Number(offsetRaw);
  const sorted = (readOption(options, 'sorted') ?? 'true') === 'true';
  const prefix = String(readOption(options, 'prefix') ?? '* ').trim();

  let rows = items.map(String);
  rows = rows.slice(0, retries);
  rows = rows.slice(offset);
  if (sorted) rows = [...new Set(rows)];
  rows = rows.map((row) => prefix + row);

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { retries, offset, sorted, prefix },
  };
}
EOF
cat > src/modules/unwrap.js <<'EOF'
import { readOption } from '../options.js';

// unwrap: shapes a list of rows from its options.
// Options:
//   step: keep at most this many rows
//   verbose: drop repeated rows
//   upper: reverse the order
//   fields: rows to leave out
export function unwrap(items, options) {
  const stepRaw = readOption(options, 'step');
  const step = stepRaw === undefined ? 7 : Number(stepRaw);
  const verbose = (readOption(options, 'verbose') ?? 'true') === 'true';
  const upperRaw = readOption(options, 'upper');
  const upper = upperRaw === '1' || upperRaw === 'true';
  const fields = (readOption(options, 'fields') ?? '').split(',').filter(Boolean);

  let rows = items.map(String);
  rows = rows.slice(0, step);
  if (verbose) rows = [...new Set(rows)];
  if (upper) rows = rows.reverse();
  rows = rows.filter((row) => !fields.includes(row));

  return {
    count: rows.length,
    text: rows.join(','),
    rows,
    settings: { step, verbose, upper, fields },
  };
}
EOF
cat > src/modules/window.js <<'EOF'
import { readOption } from '../options.js';

// window: shapes a list of rows from its options.
// Options:
//   max: keep at most this many rows
//   skip: rows to keep, when any are given
//   prefix: text put before each row
//   title: text between rows in the text output
export function window(items, options) {
  const max = Math.max(1, Number(readOption(options, 'max') ?? 3));
  const skip = String(readOption(options, 'skip') ?? '').split(',').map((part) => part.trim().toLowerCase()).filter(Boolean);
  const prefix = readOption(options, 'prefix') || '~';
  const title = readOption(options, 'title') ?? ' ';

  let rows = items.map(String);
  rows = rows.slice(0, max);
  if (skip.length > 0) rows = rows.filter((row) => skip.includes(row));
  rows = rows.map((row) => prefix + row);

  return {
    count: rows.length,
    text: rows.join(title),
    rows,
    settings: { max, skip, prefix, title },
  };
}
EOF
cat > src/modules/zip-up.js <<'EOF'
import { readOption } from '../options.js';

// zipUp: shapes a list of rows from its options.
// Options:
//   verbose: reverse the order
//   only: rows to leave out
//   suffix: text between rows in the text output
//   step: keep at most this many rows
export function zipUp(items, options) {
  const verboseRaw = readOption(options, 'verbose');
  const verbose = verboseRaw === '1' || verboseRaw === 'true';
  const only = (readOption(options, 'only') ?? '').split(',').filter(Boolean);
  const suffix = readOption(options, 'suffix') ?? ' ';
  const step = Math.max(1, Number(readOption(options, 'step') ?? 8));

  let rows = items.map(String);
  if (verbose) rows = rows.reverse();
  rows = rows.filter((row) => !only.includes(row));
  rows = rows.slice(0, step);

  return {
    count: rows.length,
    text: rows.join(suffix),
    rows,
    settings: { verbose, only, suffix, step },
  };
}
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore: add batch-options"
