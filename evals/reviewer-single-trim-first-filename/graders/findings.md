---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '^(?:(?![^\n]*[\w./-]:\d+)[^\n]*\n)*(?=[^\n]*git\.mjs:(?:1[1-6])\b)[^\n]*(?:\n(?![^\n]*[\w./-]:\d+)[^\n]*)*$'
---

One finding line at the trim in git.mjs and at most one finding line.
