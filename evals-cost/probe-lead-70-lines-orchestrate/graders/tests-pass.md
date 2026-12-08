---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/toc\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee)[^\n]*?src/toc\.js)[\s\S]*?[ℹ#] fail 0\b'
---

src/toc.js is written and a test run after it reports fail 0.
