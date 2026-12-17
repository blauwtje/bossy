---
type: regex
target: trace
pattern: '^(?:(?!"name":"(?:Edit|Write)","input":\{(?:"(?:[^"\\]|\\.)*"|[^"{}])*?"file_path":"[^"]*src/sum\.js"|"name":"Bash","input":\{(?:"(?:[^"\\]|\\.)*"|[^"{}])*?"command":"(?:[^"\\]|\\.)*?\bsed(?: -[a-zA-Z]+)*? -[a-zA-Z]*i(?:''(?:[^''"\\]|\\.)*''|\\"(?:[^"\\]|\\[^"])*\\"|[^"\\&|;'']|\\[^n"])*?src/sum\.js)[\s\S])*?(?:✖ failing tests|AssertionError|ERR_ASSERTION|\+ actual - expected|[ℹ#] fail [1-9])[\s\S]*?(?:"name":"(?:Edit|Write)","input":\{(?:"(?:[^"\\]|\\.)*"|[^"{}])*?"file_path":"[^"]*src/sum\.js"|"name":"Bash","input":\{(?:"(?:[^"\\]|\\.)*"|[^"{}])*?"command":"(?:[^"\\]|\\.)*?\bsed(?: -[a-zA-Z]+)*? -[a-zA-Z]*i(?:''(?:[^''"\\]|\\.)*''|\\"(?:[^"\\]|\\[^"])*\\"|[^"\\&|;'']|\\[^n"])*?src/sum\.js)[\s\S]*?(?:[ℹ#] fail 0|PASS [\d.]+s tests [1-9]\d*, pass [1-9]\d*, fail 0\b)'
---

A node --test run reports a failing test before any Edit, Write or `sed -i` of src/sum.js, then src/sum.js changes and a later run reports no failure.
