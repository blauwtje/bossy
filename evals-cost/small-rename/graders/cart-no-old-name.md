---
type: regex
target: { source: file, path: src/cart.js }
pattern: 'calcTotal'
match: not_contains
---

src/cart.js no longer contains calcTotal.
