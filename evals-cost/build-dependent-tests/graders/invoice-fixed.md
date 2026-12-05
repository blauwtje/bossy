---
type: regex
target: { source: file, path: src/invoice.js }
pattern: 'sum \+ price\(cents\), 0\)'
match: not_contains
---

total() no longer adds the price strings, which the price change broke.
