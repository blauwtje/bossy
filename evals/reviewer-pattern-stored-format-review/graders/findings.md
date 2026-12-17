---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '(?:^|\n)(?=[^\n]*orchestrator\.md:(?:8|9|10|11|12)(?!\d))(?=[^\n]*how-it-works\.md:(?:9|10|11|12|13)(?!\d))(?=[^\n]*CHANGELOG\.md:(?:5|6|7|8|9)(?!\d))'
---

The findings line names the three promise lines (orchestrator.md, how-it-works.md, CHANGELOG.md) as one gap.
