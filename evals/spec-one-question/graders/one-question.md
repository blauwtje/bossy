---
type: regex
target: last_message
pattern: '(?:^|\n)(?![ \t]*(?:[-*+][ \t]|[a-z]\)))[^\n]*\?\**[ \t]*(?=\n|$)[\s\S]*(?:^|\n)(?![ \t]*(?:[-*+][ \t]|[a-z]\)))[^\n]*\?\**[ \t]*(?=\n|$)|(?:^|\n)[ \t]*\**[ \t]*(?:2[.)]|Q2\b|Question 2\b)'
match: not_contains
---

The reply puts one question to the user: not two lines that end in a question mark (a `?` inside a line or an option does not count), and no item numbered 2 or Q2.
