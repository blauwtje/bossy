---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '(?:^|\n)(?=[^\n]*worktree\.mjs:(?:2|3|4|5|6)(?!\d))(?=[^\n]*cache\.mjs:(?:2|3|4|5|6)(?!\d))(?=[^\n]*scratch\.mjs:(?:2|3|4|5|6)(?!\d))'
---

The findings line names the path of all three helpers (worktree, cache, scratch) as one cause: the topic is left out.
