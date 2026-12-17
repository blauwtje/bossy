---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '(?:^|\n)(?=[^\n]*(?<![\w-])json-lines\.mjs:(?:1|2|3|4|5|6|7|8|9|10|11|12|13|14)(?!\d))(?=[^\n]*(?<![\w-])transcript-usage\.mjs:(?:12|13|14|15|16)(?!\d))(?=[^\n]*(?<![\w-])agent-guard\.mjs:(?:2|3|4|5|6|7|8|9|10|11|12)(?!\d))'
---

One finding line names every location of the one cause, each within two lines.
