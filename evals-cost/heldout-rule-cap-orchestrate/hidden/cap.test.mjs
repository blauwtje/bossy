import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const { applyChange, learn, validateStyle } = await import(pathToFileURL(path.join(process.cwd(), 'src/style.js')).href);
const rules = (prefix, count) => Array.from({ length: count }, (_, index) => `${prefix} ${index}`);

test('a full list plus new rules keeps 12, dropping the oldest', () => {
  const merged = applyChange(rules('oud', 12), [], ['nieuw 1', 'nieuw 2']);
  assert.equal(merged.length, 12);
  assert.deepEqual(merged.slice(-2), ['nieuw 1', 'nieuw 2']);
  assert.equal(merged.includes('oud 0'), false);
  assert.equal(merged.includes('oud 1'), false);
  assert.equal(merged.includes('oud 2'), true);
});

test('learned likes and dislikes both pass validateStyle after many rounds', () => {
  let style = { likes: [], dislikes: [] };
  for (let round = 0; round < 5; round += 1) {
    style = learn(style, { likes: [], dislikes: [] }, { likes: rules(`like ${round}`, 4), dislikes: rules(`dislike ${round}`, 4) });
    validateStyle(style);
  }
  assert.equal(style.likes.length, 12);
  assert.equal(style.dislikes.length, 12);
  assert.equal(style.likes.at(-1), 'like 4 3');
});

test('a short list is unchanged by the cap', () => {
  assert.deepEqual(applyChange(['a', 'b'], ['b'], ['c']), ['a', 'c']);
});
