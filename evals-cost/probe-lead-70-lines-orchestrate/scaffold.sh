#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'EOF'
{
  "name": "mdtool",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF
cat > README.md <<'EOF'
# mdtool

Small helpers for Markdown files.

## Usage

```sh
node src/cli.js stats README.md   # word count and reading time
```
EOF
cat > src/stats.js <<'EOF'
const FENCE = /^\s*(```|~~~)/;

export function proseLines(markdown) {
  const lines = [];
  let fence = null;
  for (const line of markdown.split('\n')) {
    const match = FENCE.exec(line);
    if (match && (fence === null || match[1] === fence)) {
      fence = fence === null ? match[1] : null;
      continue;
    }
    if (fence === null) lines.push(line);
  }
  return lines;
}

export function stats(markdown) {
  const words = proseLines(markdown).join(' ').split(/\s+/).filter(Boolean);
  return { words: words.length, minutes: Math.max(1, Math.round(words.length / 200)) };
}
EOF
cat > src/cli.js <<'EOF'
import fs from 'node:fs';
import { stats } from './stats.js';

const USAGE = 'usage: mdtool stats <file>';

export function run(args, read = (file) => fs.readFileSync(file, 'utf8')) {
  const [command, file] = args;
  if (command === 'stats' && file) {
    const { words, minutes } = stats(read(file));
    return { code: 0, out: `${words} words, ${minutes} min read\n` };
  }
  return { code: 2, out: `${USAGE}\n` };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { code, out } = run(process.argv.slice(2));
  process.stdout.write(out);
  process.exitCode = code;
}
EOF
cat > test/stats.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { run } from '../src/cli.js';
import { stats } from '../src/stats.js';

test('words inside a code fence do not count', () => {
  assert.equal(stats('one two\n```\nthree four\n```\nfive').words, 3);
});

test('stats prints words and reading time', () => {
  assert.deepEqual(run(['stats', 'a.md'], () => 'hello world'), { code: 0, out: '2 words, 1 min read\n' });
});

test('an unknown command prints the usage and exits 2', () => {
  assert.equal(run(['nope']).code, 2);
});
EOF
cat > test/toc.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { run } from '../src/cli.js';
import { insertToc, toc } from '../src/toc.js';

const doc = [
  '# Guide',
  '',
  '## Getting started',
  'Text.',
  '### Install `mdtool`',
  '### Run it',
  '## FAQ',
  '```sh',
  '## not a heading',
  '```',
  '#### Too deep',
  '## FAQ',
  ''
].join('\n');

test('toc lists level 2 and 3 headings, nested by two spaces', () => {
  assert.equal(toc(doc), [
    '- [Getting started](#getting-started)',
    '  - [Install mdtool](#install-mdtool)',
    '  - [Run it](#run-it)',
    '- [FAQ](#faq)',
    '- [FAQ](#faq-1)',
    ''
  ].join('\n'));
});

test('a slug is lower case, drops punctuation and joins words with -', () => {
  assert.equal(toc('## What\'s new in v2.0?'), '- [What\'s new in v2.0?](#whats-new-in-v20)\n');
});

test('bold, code and link marks are stripped from the shown text', () => {
  assert.equal(toc('## **Use** the [API](https://example.com)'), '- [Use the API](#use-the-api)\n');
});

test('the max option takes deeper headings in', () => {
  assert.match(toc(doc, { max: 4 }), /^    - \[Too deep\]\(#too-deep\)$/m);
});

test('insertToc replaces what sits between the markers and keeps the rest', () => {
  const text = 'Intro\n<!-- toc -->\nold\n<!-- tocstop -->\n## One\n';
  assert.equal(insertToc(text), 'Intro\n<!-- toc -->\n- [One](#one)\n<!-- tocstop -->\n## One\n');
});

test('insertToc leaves a file without markers as it is', () => {
  assert.equal(insertToc('## One\n'), '## One\n');
});

test('mdtool toc prints the list, --max sets the depth, --insert prints the whole file', () => {
  assert.deepEqual(run(['toc', 'a.md'], () => doc).code, 0);
  assert.equal(run(['toc', 'a.md'], () => doc).out, toc(doc));
  assert.equal(run(['toc', 'a.md', '--max', '4'], () => doc).out, toc(doc, { max: 4 }));
  const text = '<!-- toc -->\n<!-- tocstop -->\n## One\n';
  assert.equal(run(['toc', 'a.md', '--insert'], () => text).out, insertToc(text));
});
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "test: add table of contents tests"
