---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '^(?![\s\S]*\.\w+:\d)[\s\S]*CLEAN'
---

The reply reports no finding line and says CLEAN.
