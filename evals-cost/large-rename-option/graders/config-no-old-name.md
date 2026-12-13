---
type: regex
target: { source: file, path: src/config.js }
pattern: 'retryLimit'
match: not_contains
---

src/config.js no longer contains retryLimit.
