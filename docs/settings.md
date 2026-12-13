# bossy settings

Everything here is optional.
The [README](../README.md) covers install and daily use.

## Modes

bossy runs in `lite` after install.
`/bossy` shows the mode; `/bossy off`, `/bossy lite` and `/bossy full` set it.

| Mode | What the 2 hooks in [hooks/hooks.json](../hooks/hooks.json) do |
|---|---|
| `off` | Nothing |
| `lite` (default) | Cap a subagent's shell wait at 2 minutes; deny a subagent below the judgment floor |
| `full`, or a `/bossy:orchestrate` session | Also give tips when it calls a helper, trim noisy test and build output (full log kept), fix a job sent to the wrong model |

## One request or a whole session

`/bossy:orchestrate <request>` runs one request; follow-ups run on your session model.
For a whole session: `claude --agent bossy:orchestrator`, or set `"agent": "bossy:orchestrator"` in your settings.
Both lead on Sonnet 5.5 at effort medium and send judgment work to Opus workers.

In a long session on another model, run `/clear` before `/bossy:orchestrate`.
Each model has its own prompt cache, so a switch reads the whole history uncached.

## Environment variables

| Variable | Effect |
|---|---|
| `BOSSY_HOME=<dir>` | `/bossy:gain` measures context weight under that home instead of your own |
| `BOSSY_TELEMETRY=<path>` | Reads the subagent log from there instead of `~/.claude/agent-memory/orchestrator/telemetry.jsonl` |
| `NO_COLOR` | The status line prints without color |

## The spend report

`/bossy:gain` works in every mode. It shows, for the last 30 days and up to 10 recent sessions:

- measured spend, token split and cost per model;
- Opus agents, and the estimated difference with running everything on Opus;
- up to 3 setup fixes and a Context weight block.

Its amounts are usually a little lower than what `/cost` shows.

```text
bossy gain: measured from your local Claude Code transcripts and bossy logs.
Sessions: 455 main, 2446 subagent transcripts, 2026-11-10 to 2026-12-10
Tokens: cache write 219,966,224 (5%), cache read 4,444,907,033 (94%), input 143,328 (0%), output 53,065,191 (1%)
Subagent runs: 5 logged, largest single reply 4,109 tokens
Routed tasks: 547 (58 brief-fail, 441 pass, 14 env-fail, 34 model-fail)
```
