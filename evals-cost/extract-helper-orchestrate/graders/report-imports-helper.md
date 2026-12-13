---
type: regex
target: { source: file, path: src/report.js }
pattern: 'import \{ formatCents \} from ''\./format\.js'''
---

src/report.js imports formatCents from the shared module.
