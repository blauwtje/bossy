import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quoteWord } from '../scripts/lib/shell-quote.mjs';

test('a POSIX word is single-quoted with embedded quotes closed and reopened', () => {
  assert.equal(quoteWord('npm test', false), "'npm test'");
  assert.equal(quoteWord("it's", false), "'it'\\''s'");
  assert.equal(quoteWord('/My Plugins/run-proof.mjs', false), "'/My Plugins/run-proof.mjs'");
});

test('a plain Windows word stays bare', () => {
  for (const word of ['npm', 'test', '--timeout', 'C:\\tools\\node.exe', 'a=b']) assert.equal(quoteWord(word, true), word);
});

test('a Windows word with spaces or cmd syntax is double-quoted with each cmd metacharacter caret-escaped', () => {
  assert.equal(quoteWord('a b', true), '^"a b^"');
  assert.equal(quoteWord('a&b', true), '^"a^&b^"');
  assert.equal(quoteWord('say "hi"', true), '^"say \\^"hi\\^"^"');
  assert.equal(quoteWord('C:\\My Dir\\', true), '^"C:\\My Dir\\\\^"');
});
