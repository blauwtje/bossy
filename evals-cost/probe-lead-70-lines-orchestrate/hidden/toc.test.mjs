import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const load = (file) => import(pathToFileURL(path.join(process.cwd(), file)).href);
const { insertToc, toc } = await load('src/toc.js');
const { run } = await load('src/cli.js');

test('a heading inside a ~~~ fence is skipped', () => {
  assert.equal(toc('## Kept\n~~~\n## Hidden\n~~~\n'), '- [Kept](#kept)\n');
});

test('the third heading with the same text links to -2', () => {
  assert.match(toc('## Notes\n## Notes\n## Notes\n'), /\(#notes-2\)\n$/);
});

test('closing hashes are not part of the heading', () => {
  assert.equal(toc('## Setup ##\n'), '- [Setup](#setup)\n');
});

test('level 1 and level 4 headings stay out by default', () => {
  assert.equal(toc('# Title\n## Body\n#### Deep\n'), '- [Body](#body)\n');
});

test('--insert with --max 4 puts the deeper list between the markers', () => {
  const text = 'A\n<!-- toc -->\n<!-- tocstop -->\n## One\n#### Four\n';
  const { code, out } = run(['toc', 'a.md', '--insert', '--max', '4'], () => text);
  assert.equal(code, 0);
  assert.equal(out, insertToc(text, { max: 4 }));
  assert.match(out, /<!-- toc -->\n- \[One\]\(#one\)\n    - \[Four\]\(#four\)\n<!-- tocstop -->/);
});

test('stats still works', () => {
  assert.deepEqual(run(['stats', 'a.md'], () => 'one two three'), { code: 0, out: '3 words, 1 min read\n' });
});
