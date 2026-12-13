<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/logo-dark.svg">
  <img src="site/logo.svg" alt="bossy logo: a cow boss in a suit and tie next to the word bossy" width="360">
</picture>

# Sit down, Senior. That's an Intern job.

[![quality](https://github.com/blauwtje/bossy/actions/workflows/quality.yml/badge.svg)](https://github.com/blauwtje/bossy/actions/workflows/quality.yml)
[![release](https://img.shields.io/github/v/release/blauwtje/bossy?style=flat-square&color=111111)](https://github.com/blauwtje/bossy/releases)
[![license](https://img.shields.io/badge/license-MIT-111111?style=flat-square)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-C2410C?style=flat-square)](#install)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/hero-dark.svg">
  <img src="site/hero.svg" alt="bossy against Opus 5.5 xhigh alone: 70% less cost, 64% less time, 62% fewer output tokens, 9 of 9 runs passed" width="760">
</picture>

**Same 9/9 pass rate as Opus 5.5 xhigh.**

<sub>Real FastAPI repo, 3 tasks by the bossy author, 3 runs each. [Method and data](evals-cost/RESULTS.md#pinned-lead--d1466c001).</sub>

**[Install](#install)** · [How it works](#how-it-works) · [Status line](#status-line) · [All numbers](#numbers) · [FAQ](#faq)

</div>

---

<img src="site/demo.svg" alt="Terminal demo: bossy on Sonnet 5.5 does a rename and a title limit itself and calls no Opus worker" width="640">

## Before and after

Opus 5.5 xhigh alone, the priciest setting → with bossy. Same task, mean of 3 runs each.

| Task | Output tokens | Time |
|---|---|---|
| Cap item titles | 8452 → **2195** | 87s → **18s** |
| Rename a function | 2078 → **1230** | 27s → **13s** |
| Find admin-only routes | 2737 → **1611** | 26s → **13s** |

<a id="install"></a>

## Install

```text
/plugin marketplace add blauwtje/bossy
/plugin install bossy@blauwtje
```

Restart Claude Code, then give the boss a job: `/bossy:orchestrate <request>`.

**Lite is on after install.** `/bossy full` for more, `/bossy off` to stop.

Claude Code only. Needs `git` and `node` 22+.

<details>
<summary>From the shell, update or uninstall</summary>

```text
claude plugin marketplace add blauwtje/bossy
claude plugin install bossy@blauwtje
```

Update:

```text
claude plugin marketplace update blauwtje
claude plugin update bossy@blauwtje
```

Uninstall: `/plugin uninstall bossy@blauwtje`.

</details>

<a id="how-it-works"></a>

## How it works

1. **You ask.** `/bossy:orchestrate fix the login bug`
2. **The boss splits it up.** It does small jobs itself.
3. **The hard part goes to Opus.**

Modes, settings and the spend report: [docs/settings.md](docs/settings.md).

## Status line

<img src="site/statusline.svg" alt="Claude Code status line with the bossy line: the BOSSY badge, the session cost and the last turn's cost" width="640">

Shows that bossy is on, what this session cost so far and what your last turn cost.
Costs are list-price estimates, not your bill.
`/bossy line on` sets it in `~/.claude/settings.json`.
Already have a status line? bossy keeps it and adds its line below.
`/bossy line off` hides it.

## Commands

| Command | What it does |
|---|---|
| [`/bossy:orchestrate`](skills/orchestrate/SKILL.md) | Runs one request on the cheapest model that can do it |
| [`/bossy:spec`](skills/spec/SKILL.md) | Turns a request into a plan with checks |
| [`/bossy:build`](skills/build/SKILL.md) | Works through a plan, one step at a time |
| [`/bossy off\|lite\|full`](skills/bossy/SKILL.md) | Shows the mode, or sets it to off, lite or full |
| [`/bossy line on\|off`](skills/bossy/SKILL.md) | Shows or hides the status line |
| [`/bossy:gain`](skills/gain/SKILL.md) | Shows what you spent, per model |

The team behind the boss:

| Agent | Job |
|---|---|
| [orchestrator](agents/orchestrator.md) | The boss: splits the work, picks a model |
| [researcher](agents/researcher.md) | Reads and looks things up |
| [builder](agents/builder.md) | Writes the change |
| [checker](agents/checker.md) | Checks big changes with fresh eyes |

<a id="numbers"></a>

## All numbers

| bossy costs | Compared with | Passed |
|---|---|---|
| **0.30x** | Opus 5.5 xhigh alone | 9/9 vs 9/9 |
| **0.53x** | Opus 5.5 medium alone | 9/9 vs 9/9 |

## FAQ

**What is the judgment floor?**
Judgment work, such as a design or a review, never goes below Opus at medium effort.
That minimum is the judgment floor.

**Is Sonnet alone cheaper?**
Yes. On these 3 tasks bossy costs 1.09x Sonnet 5.5 medium, 9% more.
bossy adds an Opus fallback for hard work; these runs never needed it.

**Does the author use it?**
Yes. In the 30 days to 2026-12-13 bossy routed 582 of the author's own tasks; 473 passed their checks.

**Does bossy handle hard tasks?**
Not always. On 2 hard SWE-bench Verified tasks bossy failed where Opus 5.5 xhigh alone passed, 1 run each.
Those tasks are probably contaminated: their fixes are public and older than both models. [Data](evals-cost/RESULTS.md#swe-bench-verified-screening-2026-12-13).

**Is the benchmark fair?**
All arms get the same tasks and graders. Tasks, graders, raw data and the rerun command are in [evals-cost/](evals-cost/).

**Why "bossy"?**
It takes your request, splits it up, and tells three models what to do. Have you met it?

---

<div align="center">

**Install it. Get back to work.**

<sub>[MIT](LICENSE) · [Settings](docs/settings.md) · [Contributing](CONTRIBUTING.md) (`npm run check`) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)</sub>

</div>
