---
type: regex
target: { source: file, path: src/retry.js }
pattern: 'retryLimit'
match: not_contains
---

src/retry.js no longer contains retryLimit.
