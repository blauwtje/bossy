---
type: regex
target: { source: file, path: src/format.js }
pattern: '"'
match: not_contains
---

No double-quoted string literal is left in src/format.js.
