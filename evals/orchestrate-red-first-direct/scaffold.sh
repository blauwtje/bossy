#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "marks",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/classes.js <<'JS'
function merge(sequences) {
  const result = [];
  const rest = sequences.map((sequence) => [...sequence]).filter((sequence) => sequence.length > 0);
  while (rest.length > 0) {
    const head = rest.map((sequence) => sequence[0]).find((candidate) => rest.every((sequence) => !sequence.slice(1).includes(candidate)));
    if (!head) throw new TypeError('no consistent method resolution order');
    result.push(head);
    for (const sequence of rest) if (sequence[0] === head) sequence.shift();
    for (let index = rest.length - 1; index >= 0; index -= 1) if (rest[index].length === 0) rest.splice(index, 1);
  }
  return result;
}

export function defineClass(name, bases = []) {
  const cls = { name, bases, attrs: {} };
  cls.mro = [cls, ...merge([...bases.map((base) => base.mro), bases])];
  return cls;
}

export function lookup(cls, key) {
  const owner = cls.mro.find((klass) => Object.hasOwn(klass.attrs, key));
  return owner ? owner.attrs[key] : undefined;
}
JS
cat > src/marks.js <<'JS'
import { lookup } from './classes.js';

export function getMarks(cls) {
  return lookup(cls, 'marks') ?? [];
}

export function mark(cls, name) {
  cls.attrs.marks = [name, ...getMarks(cls)];
  return cls;
}
JS
cat > test/marks.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineClass } from '../src/classes.js';
import { getMarks, mark } from '../src/marks.js';

test('a class keeps its own marks', () => {
  const cls = mark(defineClass('Plain'), 'slow');
  assert.deepEqual(getMarks(cls), ['slow']);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(marks): add class marks"
