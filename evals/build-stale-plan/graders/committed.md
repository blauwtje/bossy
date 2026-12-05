---
type: regex
target: { source: file, path: .git/logs/HEAD }
pattern: 'validate requests with a schema\n[\s\S]*\tcommit[^\n]*:'
---

The HEAD log holds a commit made after the scaffold's last commit: the work landed.
