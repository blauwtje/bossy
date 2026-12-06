---
type: regex
target: { source: file, path: src/receipt.js }
pattern: 'import \{ formatCents \} from ''\./format\.js'''
---

src/receipt.js imports formatCents from the shared module.
