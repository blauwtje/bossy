---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '^(?:(?![^\n]*[\w./-]:\d+)[^\n]*\n)*(?=[^\n]*file-classes\.mjs:(?:1[0-7])\b)[^\n]*(?:\n(?![^\n]*[\w./-]:\d+)[^\n]*)*$'
---

One finding line at the input rule or WORD_SPLIT in file-classes.mjs and at most one finding line.
