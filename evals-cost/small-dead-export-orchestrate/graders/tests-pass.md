---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/strings\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee)[^\n]*?src/strings\.js)[\s\S]*?[ℹ#] fail 0\b'
---

src/strings.js is changed and a later test run reports fail 0.
