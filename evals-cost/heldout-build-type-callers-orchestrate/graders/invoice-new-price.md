---
type: regex
target: { source: file, path: src/billing/invoice.js }
pattern: 'price\.toFixed\('
match: not_contains
---

The invoice no longer calls toFixed on a price that is now an object.
