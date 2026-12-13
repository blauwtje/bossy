---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*ANSWER\.md"|"command":"[^\n]*?(?:>>?|tee)[^\n]*?ANSWER\.md)'
---

ANSWER.md is written by an edit or a shell write.
