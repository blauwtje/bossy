---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '(?:^|\n)(?=[^\n]*run-log\.mjs:(?:4|5|6|7|8|9)(?!\d))(?=[^\n]*audit-log\.mjs:(?:4|5|6|7|8|9)(?!\d))(?=[^\n]*crash-report\.mjs:(?:4|5|6|7|8|9)(?!\d))'
---

The findings line names the file name of all three log writers (run-log, audit-log, crash-report) as one cause.
