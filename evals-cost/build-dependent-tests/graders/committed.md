---
type: regex
target: { source: file, path: .git/logs/HEAD }
pattern: '\tcommit(?! \(initial\))[^\n]*:'
---

The HEAD log holds a commit made after the scaffold commit: the work landed.
