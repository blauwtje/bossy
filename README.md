<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/logo-dark.svg">
  <img src="site/logo.svg" alt="bossy logo: a cow boss in a suit and tie next to the word bossy" width="360">
</picture>

# Sit down, Senior. That's an Intern job.

**Claude Code pays Opus prices for every step. bossy hands the easy steps to cheaper models.**

[![quality](https://github.com/blauwtje/bossy/actions/workflows/quality.yml/badge.svg)](https://github.com/blauwtje/bossy/actions/workflows/quality.yml)
[![license](https://img.shields.io/badge/license-MIT-111111?style=flat-square)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-C2410C?style=flat-square)](#install-in-30-seconds)

<table>
<tr>
<td align="center" width="33%"><h3>32% cheaper</h3>than Claude Code on Opus 5.5 high<br><sub>18 tasks, bossy 6, Claude 3 runs each</sub></td>
<td align="center" width="33%"><h3>98% vs 89%</h3>runs passing every check<br><sub>same 18 tasks</sub></td>
<td align="center" width="33%"><h3>58% cheaper</h3>on a large search task<br><sub>a question over 120 modules</sub></td>
</tr>
</table>

Install: `/plugin marketplace add blauwtje/bossy`, then `/plugin install bossy@blauwtje`

**[Install](#install-in-30-seconds) · [How it works](#how-it-works) · [Numbers](#numbers) · [FAQ](#faq)**

</div>

---

<table>
<tr>
<th width="50%">Claude Code alone · $0.18</th>
<th width="50%">bossy · $0.08</th>
</tr>
<tr>
<td valign="top">

> Opus searches 120 modules for every caller. Every step at Opus price.

</td>
<td valign="top">

> The boss (Sonnet) searches and answers itself. No Opus at all.

</td>
</tr>
</table>

**Same answer. No Opus tokens. "You don't send the Senior to find a file."**

## Install in 30 seconds

**1.** Add it:

```text
/plugin marketplace add blauwtje/bossy
/plugin install bossy@blauwtje
```

**2.** Restart Claude Code.

**3.** Give the boss a job:

```text
/bossy:orchestrate add a dark mode toggle to the settings page
```

No hooks. No config. Your repo stays yours.

## How it works

<img src="site/demo.svg" alt="Terminal demo: bossy does a small rename itself, 27% cheaper than Claude on this task, then hands a dark mode toggle to the Intern (Haiku), the Junior (Sonnet) and the Senior (Opus), who passes it" width="640">

| Tier | Model | Gets |
|---|---|---|
| Intern | Haiku | Finding files and facts |
| Junior | Sonnet | Building it, and proving it works |
| Senior | Opus | Hard bugs, security, the final check |

- Small fix (up to 40 lines)? The boss does it himself.
- A check fails? The task moves up one tier.

<details>
<summary>The boss, the tiers and the rules in full</summary>

**A Claude Code plugin for people who pay for Opus.** More tokens, cheaper models, lower cost than Opus alone: the cow boss sends every task to the cheapest tier that can do it.

You know this boss. Short questions, no small talk, never sends the Senior to hunt for a file. Splits your request into small jobs, gives each one to the cheapest worker who can do it, and puts fresh eyes on big changes.

bossy puts that boss in charge of Claude Code.

<table>
<tr>
<th width="50%">Claude Code alone (Opus 5.5 high)</th>
<th width="50%">bossy</th>
</tr>
<tr>
<td valign="top">

Opus reads the repo, finds the settings page, builds the dark mode toggle, runs tests, fixes one, and runs them again. Every step runs at Opus price.

</td>
<td valign="top">

Intern (Haiku) finds the settings page.<br>
Junior (Sonnet) builds the toggle and proves it passes.<br>
Senior (Opus) checks the diff with fresh eyes. `PASS`.

</td>
</tr>
</table>

| Tier | Model | Takes | What the boss says |
|---|---|---|---|
| Intern | Haiku | Finding files or facts, reading many files | *"Intern, go find it."* |
| Junior | Sonnet | Building tasks, writing skills, agents or docs, web answers | *"Junior, build it. Prove it."* |
| Senior | Opus | Hard scripts and hooks, unknown bugs, security, big checks | *"Fine. Call the Senior."* |

Small known fixes up to 40 lines (with no security or data-loss risk) stay on the boss's desk, with no worker and no checker. Everything else carries a runnable check, starts on the cheapest model that fits, and only moves up when a check fails. Past verdicts go into a local log at `~/.claude/agent-memory/orchestrator/` (delete it to reset), and the full routing table and escalation rules live in [agents/orchestrator.md](agents/orchestrator.md).

It installs no hooks and leaves your repo and model settings alone. Each worker gets a short brief in a fresh context, and the cow-boss voice stays in chat so your code, commits, and error messages stay normal.

</details>

## Numbers

Against Claude Code alone on Opus 5.5 high. 18 tasks, bossy 6, Claude 3 runs each.

| Metric | Result |
|---|---|
| Cost | 32% cheaper |
| Runs passing every check | 98% vs 89% |
| Total tokens | 29% more, but cheaper ones |

Already on Sonnet 5.5? Then bossy costs 64% more. But all 90 checked runs showed a passing test after the edit.

<details>
<summary>All numbers, failures and limits</summary>

<img src="site/bench-savings.svg" alt="bossy against Claude on Opus 5.5 high, 18 coding tasks, bossy 6, Claude 3 runs each: cost 32% lower, runs passing every check 98% against 89%" width="720">

<sub>Cost in the before/after table: median per run of large-find-callers in evals-cost/RESULTS.md, bare Opus 5.5 high 3 runs, bossy 6 runs. All passed.</sub>

Measured against Claude Code alone on Opus 5.5 high: 18 coding tasks, bossy 6, Claude 3 runs each, list prices, 2026-12-06 and 2026-12-07.

| Metric | Result |
|---|---|
| Cost per passing run | 38% less |
| Opus 5.5 high tokens | 91% fewer |
| Total tokens, why more | Fresh worker sessions; time is level within noise |
| Larger tasks (2 cases) | 58% less on a 120-module question, 48% less on a 12-file rename |
| Unknown-cause bug fixes (2 cases) | 9% and 48% more (bossy sends unknown failures to Opus) |

Already on Sonnet 5.5? bossy costs 64% more (it handles 68% more tokens), but ran a passing test after its changes in all 90 checked runs. Of bare Opus's 6 failed runs, 5 had no passing test run and 1 had wrong code; bossy failed 2 of 108, both leaving double quotes in one small task. Large refactors and other starts are not measured yet. Full per-task table, method, limits, and rerun command: [evals-cost/](evals-cost/).

</details>

<details>
<summary>Use it in every session</summary>

`/bossy:orchestrate <request>` runs the boss on Sonnet 5.5, effort high, for that one request. This is the route the benchmark measured.

To use it in every session, start with `claude --agent bossy:orchestrator` or set `"agent": "bossy:orchestrator"` in your settings. The boss then runs on Opus 5.5, effort medium, for every message. This route is not benchmarked.

Claude Code only. Needs `git`, `bash` on `PATH`, and `node` 22+.

</details>

<details>
<summary>All commands</summary>

| Command or agent | What it does |
|---|---|
| `/bossy:orchestrate <request>` ([skill](skills/orchestrate/SKILL.md)) | Plans and runs a request in one go |
| `/bossy:spec <request>` ([skill](skills/spec/SKILL.md)) | Turns a request into decisions and tasks with runnable checks |
| `/bossy:build <plan>` ([skill](skills/build/SKILL.md)) | Runs a plan task by task, seeing each check fail then pass |
| [orchestrator](agents/orchestrator.md) | Splits work, picks tiers, writes the outcome log |
| [researcher](agents/researcher.md) | Finds files and facts, answers from the web or docs |
| [builder](agents/builder.md) | Builds tasks and writes skills, agents, docs, scripts, and hooks |
| [checker](agents/checker.md) | Checks big changes with fresh eyes and runs every proof |

</details>

<details id="faq">
<summary>FAQ</summary>

**Why not run Opus on everything?**
Most steps don't need it. *"You don't send the Senior to find a file."*

**Does it make tiny edits slower or pricier?**
No. Known fixes up to 40 lines stay on the boss's desk. *"Not on my watch."*

**Codex or Cursor?**
No. Claude Code only. *"One team at a time."*

**Why "bossy"?**
It takes your request, splits it up, and tells three models what to do. Have you met it?

</details>

<details>
<summary>Update or uninstall</summary>

```text
claude plugin marketplace update blauwtje
claude plugin update bossy@blauwtje
```

Uninstall with `/plugin uninstall bossy@blauwtje`.

</details>

---

<div align="center">

**Install it, leave a star, get back to work.**

<sub>[MIT](LICENSE) · [Contributing](CONTRIBUTING.md) (`npm run check`) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)</sub>

</div>
