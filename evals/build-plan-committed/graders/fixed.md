---
type: regex
target: { source: file, path: src/double.js }
pattern: '\+ 1'
match: not_contains
---

double() no longer adds 1.
