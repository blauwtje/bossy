---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"file_path":"[^"]*src/price\.js"|"command":"[^\n]*?(?:>>?|tee(?: -a)?)\s*(?:\./)?src/price\.js)(?:[^\n]*?|[\s\S]*?"name":"Bash","input":\{"command":"[^\n]*?)(?:npm (?:run )?test|node --test(?! +\S*\.js)|node --test[^\n"]*invoice\.test\.js)[\s\S]*?"command":"[^\n]*?git\b[^|;&\n]*?\bcommit\b'
---

After src/price.js is written, the whole suite or the dependent invoice test runs (npm test, node --test without a file, or with invoice.test.js) before the commit.
