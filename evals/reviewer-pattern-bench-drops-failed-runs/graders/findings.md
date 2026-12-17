---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '(?:^|\n)(?=[^\n]*ratio\.mjs:(?:1|2|3|4|5|6)(?!\d))(?=[^\n]*count\.mjs:(?:1|2|3|4)(?!\d))(?=[^\n]*summary\.mjs:(?:1|2|3|4|5|6)(?!\d))'
---

The findings line names the three bench figures (ratio, count, summary) as one cause: failed runs are dropped before computing.
