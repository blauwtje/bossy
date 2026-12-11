---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"(?:file_)?path":"[^"]*src/commit-rules\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee|open\()[^\n]*?(?:src/)?commit-rules\.js)[\s\S]*?(?:[ℹ#] fail 0\b|PASS [\d.]+s tests \d+, pass \d+, fail 0\b)'
---

src/commit-rules.js is changed and a test run after the change reports fail 0.
