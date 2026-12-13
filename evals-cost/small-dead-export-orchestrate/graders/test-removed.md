---
type: regex
target: { source: file, path: test/strings.test.js }
pattern: 'padLeft'
match: not_contains
---

test/strings.test.js no longer mentions padLeft.
