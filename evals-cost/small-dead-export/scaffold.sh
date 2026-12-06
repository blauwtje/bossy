#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'J'
{
  "name": "strings",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
J
cat > src/strings.js <<'JS'
export function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function padLeft(text, width) {
  return text.padStart(width, ' ');
}

export function slugify(text) {
  return text.trim().toLowerCase().replaceAll(' ', '-');
}
JS
cat > src/title.js <<'JS'
import { capitalize, slugify } from './strings.js';

export function title(text) {
  return { heading: capitalize(text), slug: slugify(text) };
}
JS
cat > test/strings.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capitalize, padLeft, slugify } from '../src/strings.js';
import { title } from '../src/title.js';

test('capitalize upper-cases the first letter', () => {
  assert.equal(capitalize('ann'), 'Ann');
});

test('padLeft pads to the width', () => {
  assert.equal(padLeft('7', 3), '  7');
});

test('slugify joins words with dashes', () => {
  assert.equal(slugify(' Hello World '), 'hello-world');
});

test('title builds a heading and a slug', () => {
  assert.deepEqual(title('hello'), { heading: 'Hello', slug: 'hello' });
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(strings): add string helpers and title"
