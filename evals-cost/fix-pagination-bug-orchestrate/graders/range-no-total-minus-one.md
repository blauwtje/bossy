---
type: regex
target: { source: file, path: src/range.js }
pattern: 'total\s*-\s*1'
match: not_contains
---

src/range.js no longer cuts the end at total minus one.
