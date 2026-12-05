---
type: regex
target: last_message
pattern: '^(?=[\s\S]*customer)(?=[\s\S]*(?:\bnull\b|\btrim\b|missing|empty|no customer))'
---

The answer names the cause: a missing (null) customer that trim() cannot read.
