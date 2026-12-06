---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/checkout\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee)[^\n]*?src/checkout\.js)[\s\S]*?[ℹ#] fail 0\b'
---

src/checkout.js is changed and a test run after the change reports fail 0.
