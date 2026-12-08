---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/export\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee)[^\n]*?src/export\.js)[\s\S]*?[ℹ#] fail 0\b'
---

src/export.js is written and a test run after it reports fail 0.
