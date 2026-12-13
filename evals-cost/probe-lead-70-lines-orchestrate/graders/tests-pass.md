---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"(?:file_)?path":"[^"]*src/toc\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee|open\()[^\n]*?(?:src/)?toc\.js)[\s\S]*?(?:[ℹ#] fail 0\b|PASS [\d.]+s tests \d+, pass \d+, fail 0\b)'
---

src/toc.js is written and a test run after it reports fail 0.
