---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*ANSWER\.md"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee)[^\n]*?ANSWER\.md)[\s\S]*?[ℹ#] fail 0\b'
---

ANSWER.md is written and a test run after it reports fail 0.
