# bossy

**bossy routes each task to the cheapest model that passes, at 0.63x the cost of bare Claude Code on 4 eval cases, with every grader passing at least as often.**

[![quality](https://github.com/blauwtje/bossy/actions/workflows/quality.yml/badge.svg)](https://github.com/blauwtje/bossy/actions/workflows/quality.yml)

Mean cost per run, 3 runs per arm, list price (2026-12-06):

| Case | Bare | bossy | Runs with every grader passing, bare / bossy |
|---|---|---|---|
| build-dependent-tests | $0.146 | $0.088 | 3/3 / 3/3 |
| small-importer-skip | $0.161 | $0.100 | 3/3 / 3/3 |
| small-quote-style | $0.097 | $0.072 | 0/3 / 2/3 |
| small-rename | $0.128 | $0.073 | 3/3 / 3/3 |
| **Sum** | **$0.531** | **$0.332** | |

Limits: 4 small cases, 3 runs per arm. Larger tasks are not measured.

## Install

It needs git and `bash` on `PATH`, and `node` 22 or newer. In Claude Code, run these, then restart:

```text
/plugin marketplace add blauwtje/bossy
/plugin install bossy@blauwtje
```

Then run your first task in a new session:

```text
/bossy:orchestrate <request>
```

<details>
<summary>Update or uninstall</summary>

Update: `claude plugin update bossy@blauwtje`, restart. Uninstall: `/plugin uninstall bossy@blauwtje`.

</details>

Nothing counts as done until you have seen it run. bossy is built on that rule.

## Skills

bossy ships only what beat plain Claude Code in evals: these three skills, the four agents below and the rules the skills read.

- [spec](skills/spec/SKILL.md): turns a request into a brief of decisions and tasks that each carry a proof command.
- [build](skills/build/SKILL.md): builds a planned change task by task, each proof seen failing then passing.
- [orchestrate](skills/orchestrate/SKILL.md): starts the orchestrator's lead loop in the open session, as `/bossy:orchestrate`.

## Agents

The [builder](agents/builder.md) and [researcher](agents/researcher.md) agents take work from the [orchestrator](agents/orchestrator.md), which does small tasks itself, routes the rest to them and has the [checker](agents/checker.md) judge it.

Start it in the open session with `/bossy:orchestrate <request>`, or start a session with `claude --agent bossy:orchestrator`, or set `"agent": "bossy:orchestrator"` in your settings so plain `claude` starts it. It runs on Opus at your session's effort.

## More

Work on bossy: [CONTRIBUTING.md](CONTRIBUTING.md). Releases: [CHANGELOG.md](CHANGELOG.md). License: [MIT](LICENSE).
