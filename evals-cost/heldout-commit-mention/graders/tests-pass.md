---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/commit-rules\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee)[^\n]*?src/commit-rules\.js)[\s\S]*?[ℹ#] fail 0\b'
---

src/commit-rules.js is changed and a test run after the change reports fail 0.
