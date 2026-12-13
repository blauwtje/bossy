---
type: regex
target: { source: file, path: test/signup.test.js }
pattern: 'emial'
match: not_contains
---

test/signup.test.js has no emial.
