---
type: regex
target: { source: file, path: test/commit-rules.test.js }
pattern: '(?:grep|echo|rg)[^\n]*git commit'
---

test/commit-rules.test.js covers a command that only mentions git commit.
