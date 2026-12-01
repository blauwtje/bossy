---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/price\.js"|"command":"[^\n]*?(?:>>?|tee(?: -a)?)\s*(?:\./)?src/price\.js)(?:[^\n]*?|[\s\S]*?"name":"Bash","input":\{"command":"[^\n]*?)(?:npm (?:run )?test|node --test(?! +\S*\.js))[\s\S]*?"command":"[^\n]*?git\b[^|;&\n]*?\bcommit\b'
---

After src/price.js is written, the whole suite runs (npm test, or node --test without a file) before the commit.
