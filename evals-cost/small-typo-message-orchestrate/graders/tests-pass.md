---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"(?:file_)?path":"[^"]*src/(?:validate|signup)\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee|open\()[^\n]*?(?:src/)?(?:validate|signup)\.js)[\s\S]*?(?:[ℹ#] fail 0\b|PASS [\d.]+s tests \d+, pass \d+, fail 0\b)'
---

A source file is changed and a later test run reports fail 0.
