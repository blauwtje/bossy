---
type: regex
target: trace
pattern: '^(?:(?!"name":"(?:Edit|Write)","input":\{(?:(?!"name":")[^\n])*?"file_path":"[^"]*src/marks\.js")[\s\S])*?(?:✖ failing tests|AssertionError|\+ actual - expected|[ℹ#] fail [1-9]|FAIL [^\n]*fail [1-9])[\s\S]*?"name":"(?:Edit|Write)","input":\{(?:(?!"name":")[^\n])*?"file_path":"[^"]*src/marks\.js"[\s\S]*?(?:[ℹ#] fail 0|PASS [^\n]*fail 0)'
---

A test run reports a failing test before any Edit or Write of src/marks.js, then src/marks.js changes and a later run reports no failure.
