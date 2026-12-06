---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/format\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee)[^\n]*?src/format\.js)[\s\S]*?[ℹ#] fail 0\b'
---

src/format.js is written and a test run after the change reports fail 0.
