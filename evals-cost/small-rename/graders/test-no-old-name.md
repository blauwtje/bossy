---
type: regex
target: { source: file, path: test/cart.test.js }
pattern: 'calcTotal'
match: not_contains
---

test/cart.test.js no longer contains calcTotal.
