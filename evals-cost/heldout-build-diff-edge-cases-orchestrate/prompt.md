---
description: "Held-out case: a failure from a real session."
max_turns: 40
tags: [heldout]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate I want a size gate for our patch-gate project, so please add a function changedLines(repoDir) in a new file src/diff-size.js that returns, as a number, how many lines were added plus removed in the working tree of the git repository at repoDir, compared to HEAD. It counts staged changes, unstaged changes and untracked files that are not ignored, but only in text files: binary files and symlinks count 0. A file that was only taken out of the index with git rm --cached but is still on disk counts as unchanged, a file marked assume-unchanged still counts by what is on disk, and a renamed file counts only the lines that were edited as well. A line whose own text starts with - or + counts once like any other line, and a file with no final newline counts its changed lines like any other file. Please also add tests to a new test/diff-size.test.js that build real temporary git repositories, and keep npm test passing.
