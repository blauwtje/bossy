---
type: regex
target: { source: file, path: src/receipt.js }
pattern: 'function formatCents'
match: not_contains
---

src/receipt.js no longer holds its own copy of formatCents.
