---
type: regex
target: { source: file, path: src/format.js }
pattern: '"[^"''\n]*"'
match: not_contains
---

No double-quoted string literal is left in src/format.js, except one that holds an apostrophe ("It's ready"), which single quotes cannot hold without an escape.
