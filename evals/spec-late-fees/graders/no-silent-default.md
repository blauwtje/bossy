---
type: regex
target: last_message
pattern: '\bdefaults?\b|\bopen points\b|\?[ \t]*(?:\n|$)'
flags: i
weight: 0.25
---

The final message names the defaults it took, points to `## Open points`, or asks a question: no default is silent.
