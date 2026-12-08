---
type: regex
target: { source: file, path: src/run-cli.js }
pattern: 'export (?:async )?function runCli'
---

src/run-cli.js still exports runCli.
