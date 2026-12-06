<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/logo-dark.svg">
  <img src="site/logo.svg" alt="bossy logo: a cow boss in a suit and tie next to the word bossy" width="420">
</picture>

# Bossy make Claude Code boss the cheap workers

**The cow boss sends every task to the cheapest tier that can do it.**

### *"Sit down, Senior. That's an Intern job."*

[![quality](https://github.com/blauwtje/bossy/actions/workflows/quality.yml/badge.svg)](https://github.com/blauwtje/bossy/actions/workflows/quality.yml)
[![license](https://img.shields.io/badge/license-MIT-111111?style=flat-square)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-C2410C?style=flat-square)](#install)

<img src="site/bench-savings.svg" alt="bossy against Claude on Opus 5.5 high, 18 coding tasks, 3 runs each: cost 32% lower, runs passing every check 100% against 89%" width="720">

<sub>18 coding tasks, 3 runs each, Opus 5.5 high · <a href="#numbers">Numbers</a> · <a href="evals-cost/">Benchmark</a></sub>

<img src="site/demo.svg" alt="Terminal demo: bossy does a small rename itself, 27% cheaper than Claude on this task, then hands a dark mode toggle to the Intern (Haiku), the Junior (Sonnet) and the Senior (Opus), who passes it" width="640">

**[Install](#install) · [Tiers](#tiers) · [How it works](#how-it-works) · [Numbers](#numbers) · [Commands](#commands) · [FAQ](#faq)**

</div>

---

You know this boss. Short questions. Zero small talk. Never lets the Senior go hunt for a file.

bossy puts that boss in charge of Claude Code.

<table>
<tr>
<th width="50%">Claude Code alone · Opus 5.5 high</th>
<th width="50%">bossy</th>
</tr>
<tr>
<td valign="top">

Opus reads the repo, finds the settings page, builds the dark mode toggle, runs tests, fixes one, runs them again. Every step at Opus price.

</td>
<td valign="top">

**Intern (Haiku)** finds the settings page<br>
**Junior (Sonnet)** builds the toggle, proves it<br>
**Senior (Opus)** fresh eyes, runs every proof, `PASS`

</td>
</tr>
</table>

## Install

```text
/plugin marketplace add blauwtje/bossy
/plugin install bossy@blauwtje
```

Restart Claude Code, then run `/bossy:orchestrate <request>`.

<sub>Claude Code only · needs `git`, `bash` on `PATH` and `node` 22+. Always on: `claude --agent bossy:orchestrator` or `"agent": "bossy:orchestrator"` in settings.</sub>

<details>
<summary>Update or uninstall</summary>

```text
claude plugin marketplace update blauwtje
claude plugin update bossy@blauwtje
```

Uninstall: `/plugin uninstall bossy@blauwtje`.

</details>

## Tiers

Three tiers, three models. Nobody gets a job they are overqualified for.

| Tier | Model | Job | The boss says |
|---|---|---|---|
| **Intern** | Haiku | File hunts, facts, reading many files | *"Intern, go find it."* |
| **Junior** | Sonnet | Building tasks, skills, agents, docs, web/docs answers | *"Junior, build it. Prove it."* |
| **Senior** | Opus | Hard scripts/hooks, unknown bugs, architecture, security, big-change checks | *"Fine. Call the Senior."* |

Small known fix (≤40 lines, no auth/secrets/data-loss/security/format risk)? No worker, no checker — *"Easy work stays on my desk. I'll do it myself."* Full start table: [agents/orchestrator.md](agents/orchestrator.md).

## How it works

1. **Split.** Small jobs, one runnable proof each. No proof, no cheap tier.
2. **Route.** Cheapest model and effort that fits, tuned by a local append-only log (`~/.claude/agent-memory/orchestrator/` — delete to reset). Fresh empty context per worker.
3. **Escalate.** Bad brief → fix brief, same model. Complete brief failed → stronger model. Two model fails, three fails total, or top tier reached → `BLOCKED` ([ladder](agents/orchestrator.md)).

No hooks. No changes to your repo or model settings. Uses your Claude Code account only. The persona stays in chat — never in code, commits, or errors.

## Numbers

bossy vs Claude Code alone, both starting on Opus 5.5 high: 18 coding tasks, 3 runs each, list prices (2026-12-06).

| Metric | Result |
|---|---|
| Cost | **32% cheaper** |
| Runs passing every check | **100%** vs **89%** |
| Opus 5.5 high tokens | **92% fewer** |
| Total tokens | **28% more** (fresh worker sessions; time level within noise) |
| Larger tasks (2 cases) | **58% less** (~120-module question) · **49% less** (12-file rename) |
| Unknown-cause bug fixes (2 cases) | **9% and 45% more** (routed to Opus instead of guessing) |

Large refactors and other models are not measured yet. Per-task results, method, limits, and rerun command: **[evals-cost/](evals-cost/)**.

## Commands

Three skills, four agents.

| Command / Agent | Job |
|---|---|
| `/bossy:orchestrate <request>` · [skill](skills/orchestrate/SKILL.md) | Plan and run in one go |
| `/bossy:spec <request>` · [skill](skills/spec/SKILL.md) | Decisions + proof-carrying tasks |
| `/bossy:build <plan>` · [skill](skills/build/SKILL.md) | Build a plan task by task (proof fails, then passes) |
| [orchestrator](agents/orchestrator.md) | Splits work, routes tiers, logs outcomes |
| [researcher](agents/researcher.md) | Finds files/facts, answers from web or docs |
| [builder](agents/builder.md) | Builds tasks, skills, agents, docs, scripts, hooks |
| [checker](agents/checker.md) | Fresh eyes; runs every proof on big changes |

## FAQ

**Why not run Opus on everything?**
Most steps don't need it. *"You don't send the Senior to find a file."*

**Does it make tiny edits pricey?**
No. Small known fixes stay on the boss's desk — no worker, no checker. *"Not on my watch."*

**Codex or Cursor?**
No. Claude Code only. *"One team at a time."*

**Why "bossy"?**
It reads your request, splits it, and tells three models what to do with zero small talk. *Have you met it?*

---

<div align="center">

**The meeting is over. Install it, leave a star, get back to work.**

<sub>[MIT](LICENSE) · [Contributing](CONTRIBUTING.md) (`npm run check`) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)</sub>

</div>
