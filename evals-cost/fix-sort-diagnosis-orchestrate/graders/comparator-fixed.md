---
type: regex
target: { source: file, path: src/sortUtil.js }
pattern: '\? 1 : -1'
match: not_contains
---

The comparator in src/sortUtil.js no longer returns -1 for equal scores.
