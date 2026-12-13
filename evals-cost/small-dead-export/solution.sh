#!/usr/bin/env bash
set -euo pipefail
cat > src/strings.js <<'JS'
export function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function slugify(text) {
  return text.trim().toLowerCase().replaceAll(' ', '-');
}
JS
cat > test/strings.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capitalize, slugify } from '../src/strings.js';
import { title } from '../src/title.js';

test('capitalize upper-cases the first letter', () => {
  assert.equal(capitalize('ann'), 'Ann');
});

test('slugify joins words with dashes', () => {
  assert.equal(slugify(' Hello World '), 'hello-world');
});

test('title builds a heading and a slug', () => {
  assert.deepEqual(title('hello'), { heading: 'Hello', slug: 'hello' });
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "refactor(strings): remove unused padLeft"
