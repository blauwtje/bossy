---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '^(?![\s\S]*\S:\d+)[\s\S]*CLEAN'
---

The reply holds CLEAN and no finding line.
