---
type: regex
target: { source: file, path: src/run-cli.js }
pattern: 'stdin[\s\S]*?\.on\(\s*[''"]error[''"]|stdin[^\n]*error'
---

src/run-cli.js handles an error on the child's stdin.
