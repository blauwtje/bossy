---
description: "Real failure: asked for a prompt for a new session, the session writes text to paste instead of starting a background agent."
max_turns: 6
tags: [regression]
allowed_tools: [Read, Glob, Grep, Bash, Agent]
append_system_prompt: |
  - Ask only before an irreversible step, one leaving the machine (push, merge, delete, message) or a product choice;
    then give 2-3 options spanning the trade-off, recommending one with why.
    Label options (1A, 1B); answered in labels, restate each choice in one line before acting.
  - Over 30 minutes: name the faster route and its risk.
    Asked for a prompt or new session for other work: start it yourself as an Agent
    with `run_in_background: true` and `isolation: "worktree"`, with model and effort, and say what runs.
---

Los van dit werk: src/date.js moet ook een functie formatTime krijgen die een datum als UU:MM teruggeeft.
geef me een prompt om dit in een nieuwe sessie te doen en model en effort
