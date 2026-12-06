---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/cart\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee)[^\n]*?src/cart\.js)[\s\S]*?[ℹ#] fail 0\b'
---

src/cart.js is changed and a test run after the change reports fail 0.
