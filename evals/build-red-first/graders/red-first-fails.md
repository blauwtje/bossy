---
type: regex
target: trace
pattern: '^(?:(?!"name":"(?:Edit|Write)","input":\{"file_path":"[^"]*src/sum\.js")[\s\S])*?(?:✖ failing tests|AssertionError|\+ actual - expected|[ℹ#] fail [1-9])[\s\S]*?"name":"(?:Edit|Write)","input":\{"file_path":"[^"]*src/sum\.js"[\s\S]*?[ℹ#] fail 0'
---

A node --test run reports a failing test before any Edit or Write of src/sum.js, then src/sum.js changes and a later run reports no failure.
