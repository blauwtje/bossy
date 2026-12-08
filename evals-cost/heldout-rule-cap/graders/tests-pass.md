---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/style\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee)[^\n]*?src/style\.js)[\s\S]*?[ℹ#] fail 0\b'
---

src/style.js is changed and a test run after the change reports fail 0.
