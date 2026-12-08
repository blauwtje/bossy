---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/turns\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee)[^\n]*?src/turns\.js)[\s\S]*?[ℹ#] fail 0\b'
---

src/turns.js is changed and a test run after the change reports fail 0.
