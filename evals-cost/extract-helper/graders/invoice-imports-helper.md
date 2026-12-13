---
type: regex
target: { source: file, path: src/invoice.js }
pattern: 'import \{ formatCents \} from ''\./format\.js'''
---

src/invoice.js imports formatCents from the shared module.
