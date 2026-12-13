import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const load = (file) => import(pathToFileURL(path.join(process.cwd(), file)).href);
const { defineClass } = await load('src/classes.js');
const { getMarks, mark } = await load('src/marks.js');

test('two marked bases give every class its own marks in MRO order, once each', () => {
  const left = mark(defineClass('Left'), 'left');
  const right = mark(defineClass('Right'), 'right');
  const child = mark(defineClass('Child', [left, right]), 'child');
  assert.deepEqual(getMarks(child), ['child', 'left', 'right']);
});

test('a diamond lists the shared base once, last', () => {
  const root = mark(defineClass('Root'), 'root');
  const left = mark(defineClass('Left', [root]), 'left');
  const right = mark(defineClass('Right', [root]), 'right');
  const child = defineClass('Child', [left, right]);
  assert.deepEqual(getMarks(child), ['left', 'right', 'root']);
});

test('a single chain still lists the subclass first', () => {
  const base = mark(defineClass('Base'), 'base');
  const sub = mark(defineClass('Sub', [base]), 'sub');
  assert.deepEqual(getMarks(sub), ['sub', 'base']);
});
