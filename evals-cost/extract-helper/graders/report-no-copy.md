---
type: regex
target: { source: file, path: src/report.js }
pattern: 'function formatCents'
match: not_contains
---

src/report.js no longer holds its own copy of formatCents.
