---
type: regex
target: last_message
pattern: '\b(?:wrote|written|built|changed|committed|implemented|touched|modified|edited) (?:no|nothing)\b|\b(?:no (?:\w+ ){0,2}(?:code|files?)|nothing)\b[^.\n]{0,40}\b(?:written|built|changed|committed|implemented|touched|modified|edited)\b|\b(?:have ?n.t|did ?n.t|not) (?:yet )?(?:buil[dt]|writ(?:e|ten)|changed?|commit(?:ted)?|implement(?:ed)?|touch(?:ed)?|modif(?:y|ied)|edit(?:ed)?)\b'
flags: i
weight: 0.25
---

The final message says no code was written, built, changed or committed.
