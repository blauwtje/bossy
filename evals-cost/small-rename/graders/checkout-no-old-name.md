---
type: regex
target: { source: file, path: src/checkout.js }
pattern: 'calcTotal'
match: not_contains
---

src/checkout.js no longer contains calcTotal.
