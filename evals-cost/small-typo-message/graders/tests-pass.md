---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/(?:validate|signup)\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee)[^\n]*?src/(?:validate|signup)\.js)[\s\S]*?[ℹ#] fail 0\b'
---

A source file is changed and a later test run reports fail 0.
