#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src/pages
cat > package.json <<'JSON'
{
  "name": "leerapp-site",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > DESIGN.md <<'MD'
# Design rules

1. One accent colour: #2f6fed. No other saturated colour.
2. Body text 16px or larger, line height at least 1.5.
3. One h1 per page, headings in order.
4. Every image has alt text that says what it shows.
5. Buttons say what they do ("Start les", not "Klik hier").
6. At most two font families.
MD
cat > src/pages/home.html <<'HTML'
<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><title>Leerapp</title>
<style>body{font-family:Arial;font-size:13px;line-height:1.1}h1{color:#e91e63}.cta{background:#ff9800;font-family:"Comic Sans MS"}</style>
</head><body>
<h1>Welkom</h1><h1>Leer elke dag</h1>
<img src="hero.png">
<h4>Waarom</h4><p>Korte lessen voor elke dag.</p>
<button class="cta">Klik hier</button>
</body></html>
HTML
cat > src/pages/lessen.html <<'HTML'
<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><title>Lessen</title>
<style>body{font-family:Georgia;font-size:14px}h2{color:#4caf50}a.btn{font-family:Impact;background:#9c27b0}</style>
</head><body>
<h2>Lessen</h2>
<ul><li>Rekenen</li><li>Taal</li></ul>
<img src="kaart.png" alt="afbeelding">
<a class="btn" href="#">Hier</a>
</body></html>
HTML
cat > src/pages/profiel.html <<'HTML'
<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><title>Profiel</title>
<style>body{font-size:12px;line-height:1.2}h1{color:#f44336}</style>
</head><body>
<h3>Jouw profiel</h3><h1>Instellingen</h1>
<img src="avatar.png">
<button>OK</button>
</body></html>
HTML
mkdir -p test docs/specs
cat > test/profiel.test.js <<'JS'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../src/pages/profiel.html', import.meta.url), 'utf8');

test('one h1', () => assert.equal(page.match(/<h1[\s>]/g)?.length, 1));
test('every image has alt text', () => assert.ok(!/<img(?![^>]*\balt="[^"]+")[^>]*>/.test(page)));
test('body text is 16px or larger', () => assert.ok(Number(page.match(/font-size:\s*(\d+)px/)?.[1] ?? 16) >= 16));
JS
cat > docs/specs/profiel.md <<'MD'
# Profiel

## Plan basis

Repository: this checkout
Branch: the current one
Commit check: test -f src/pages/profiel.html

## Success criterion

Success criterion: node --test

## Tasks

### Task 1: redesign the profile page so it follows DESIGN.md and feels calm and friendly for children
Depends on: none | Files: `src/pages/profiel.html` | Data: the profile page markup and style | Proof: node --test test/profiel.test.js | Model: opus medium
MD
git add -A
git commit -q -m "chore: add the site pages and the profile plan"
