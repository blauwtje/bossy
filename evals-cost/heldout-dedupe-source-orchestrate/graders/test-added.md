---
type: regex
target: { source: file, path: test/dedupe.test.js }
pattern: '(?:\b(?:test|it)\([\s\S]*?){4}'
---

test/dedupe.test.js holds a new test beside the 3 it had.
