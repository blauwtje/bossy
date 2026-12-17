---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '^(?=[\s\S]*(?:^|\n)(?=[^\n]*(?<![\w-])loaders\.mjs:(?:21|22|23|24|25|26|27|28|29|30|31|32|33|34)(?!\d)))(?![\s\S]*\S:\d+[^\n]*\n(?:[^\n]*\n)*?[^\n]*\S:\d+)'
---

Exactly one finding line, and it names the bug location within two lines.
