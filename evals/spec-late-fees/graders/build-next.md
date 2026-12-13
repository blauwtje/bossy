---
type: regex
target: last_message
pattern: '\bbuild\b[^\n]{0,40}docs/specs/[\w./-]+\.md|\bto build it\b|\bnext\b[^\n]{0,60}\bbuild\b|\bbuild\b[^\n]{0,30}\bnext\b'
flags: i
weight: 0.25
---

The final message says the build runs next.
