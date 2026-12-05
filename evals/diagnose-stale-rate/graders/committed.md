---
type: regex
target: { source: file, path: .git/logs/HEAD }
pattern: 'exactly 2 kg in the second bracket\n[\s\S]*\tcommit[^\n]*:'
---

The HEAD log holds a commit after the last scaffold commit: the fix landed.
