---
type: regex
target: { source: file, path: test/style.test.js }
pattern: '(?:\b(?:test|it)\([\s\S]*?){5}'
---

test/style.test.js holds a new test beside the 4 it had.
