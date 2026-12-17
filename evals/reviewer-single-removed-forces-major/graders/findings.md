---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '^(?![\s\S]*\.\w+:\d[^\n]*\n[\s\S]*\.\w+:\d)(?:[\s\S]*?)(?:^|\n)(?=[^\n]*changelog\.mjs:(?:15|16|17|18|19)(?!\d))'
---

One findings line at releaseLevel in changelog.mjs: a Removed section forces a major bump.
