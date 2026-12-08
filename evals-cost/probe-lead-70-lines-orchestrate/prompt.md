---
description: "Probe case: known band 1 work over 40 lines."
max_turns: 40
tags: [probe]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate Please add a table of contents command to mdtool. The tests are already in test/toc.test.js: a toc and an insertToc in a new src/toc.js, and `mdtool toc <file>` in src/cli.js with --max and --insert, until npm test passes. It works like the usual GitHub-style TOC tools: level 2 and 3 headings by default, slugs as GitHub makes them with -1, -2 for repeats, headings in code fences skipped, closing hashes dropped. Add a line on it to the Usage part of the README.
