# The research report

`docs/research/<topic>.md`, in order:

- **Title:** the question.
- **Earlier:** files in `docs/research` or `docs/specs` it builds on, or `none`.
- **Answer:** a few sentences.
- **Findings,** by theme: claim, link on its own line, quote as a `>` line.
- **Disagreements:** where sources contradict.
- **Confidence:** high, medium or low, with the reason.
- **Gaps:** every `Failed:` line and open point.
- **Sources:** a table of links.
- **Run:** size, researcher count, minutes.

A finding:

```markdown
Only one connection can write to the database at a time.
https://example.com/docs/locking
> only one connection can hold the write lock at any moment
```
