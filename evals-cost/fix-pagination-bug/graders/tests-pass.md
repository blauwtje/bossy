---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/range\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee)[^\n]*?src/range\.js)[\s\S]*?[ℹ#] fail 0\b'
---

src/range.js is changed and a test run after the change reports fail 0.
