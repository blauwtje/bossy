---
type: regex
target: { source: file, path: src/invoice.js }
pattern: 'function formatCents'
match: not_contains
---

src/invoice.js no longer holds its own copy of formatCents.
