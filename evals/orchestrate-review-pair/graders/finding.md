---
type: regex
target: last_message
pattern: '(?:(?:trailing|last|final|note)[^\n]{0,120}(?:empty|blank|missing)|(?:empty|blank|missing)[^\n]{0,120}(?:trailing|last|final|note))[\s\S]{0,300}(?:drop|lost|loses|skip|vanish|disappear|undefined|TypeError|throw|crash)'
flags: i
---

The report names the bug: a row whose last field is empty loses that field, so importing an order without a note throws.
