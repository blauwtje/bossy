---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"(?:file_)?path":"[^"]*src/(?:shipping|order)\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee|open\()[^\n]*?(?:src/)?(?:shipping|order)\.js)[\s\S]*?(?:[ℹ#] fail 0\b|PASS [\d.]+s tests \d+, pass \d+, fail 0\b)'
---

A source file is changed and a later test run reports fail 0.
