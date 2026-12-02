---
name: search
description: "Writes a cited research report from pages read in the run. Use when the user says 'search for', 'research X' or 'find sources on' a question. Not for this repo's code or a video url."
argument-hint: "question"
disable-model-invocation: true
---

# Search

**No claim without a quote from a page you read in this run.** A claim without its source cannot be checked, and memory of a page is not the page.

## Look first

Search `docs/research` and `docs/specs` with `rg` for the topic. When a match answers the whole question and the user did not ask for a fresh run, reply with its answer, path and date, and stop. Otherwise ask only what those files leave open.

## Size the run

| Question | Size | Researchers |
|---|---|---|
| One fact | quick | 1 |
| A few named things compared | standard | 4 to 5 |
| An open question | deep | 8 to 15 |

The user's words override this table. Give each researcher one sub-question from a different angle, such as novice and expert or critic and fan.

## Send the researchers

Send one fresh `exo:researcher` per sub-question in one message, each with `Sources: web`, its sub-question, the sources the user named (only those, when the user said only), 15 tool calls and a result file `<scratch>/search-<topic>-q<n>.md`. It searches with WebSearch, `gh search` or a site's search API (Hacker News Algolia, Stack Exchange, Wikipedia, arXiv), and writes each finding as claim, link and word-for-word quote, and `Failed: <url> <reason>` per unreadable page. For many items of one kind, such as repos or posts, it fetches them in one script: small fields from a paged list query (GitHub GraphQL search returns 100 per page), then large bodies such as READMEs in parallel to files, never one call per item.

Read only the result files. For a sub-question with no usable finding, or the first when the question asks for a list, send one more researcher by a different route, such as the first-party docs.

## Write the report

Write `docs/research/<topic>.md` in the user's language, as [references/report.md](references/report.md) lays out. A finding with one source, or only secondary sources, is at most medium confidence.

## Check the quotes

Send one fresh `exo:researcher` with `Sources: web` and the report path. It refetches each link and lists each quote missing from its page and each claim the quote does not support. Fix or drop each once.

Reply with the short answer and the report path:

```text
Most teams cache build output per branch; two of five sources warn that a shared cache can leak secrets (high confidence).
Report: docs/research/build-cache.md
```

Next: `exo:spec`, when the answer feeds a change.
