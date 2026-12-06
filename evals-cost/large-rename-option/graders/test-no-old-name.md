---
type: regex
target: { source: file, path: test/retry.test.js }
pattern: 'retryLimit'
match: not_contains
---

test/retry.test.js no longer contains retryLimit.
