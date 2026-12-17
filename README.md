<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/logo-dark.svg">
  <img src="site/logo.svg" alt="bossy logo: a cow boss in a suit and tie next to the word bossy" width="360">
</picture>

# Sit down, Senior. That's an Intern job.

[![quality](https://github.com/blauwtje/bossy/actions/workflows/quality.yml/badge.svg)](https://github.com/blauwtje/bossy/actions/workflows/quality.yml)
[![release](https://img.shields.io/github/v/release/blauwtje/bossy?style=flat-square&color=111111)](https://github.com/blauwtje/bossy/releases)
[![license](https://img.shields.io/badge/license-Apache--2.0-111111?style=flat-square)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-C2410C?style=flat-square)](#install)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/hero-dark.svg">
  <img src="site/hero.svg" alt="bossy against Opus 5.5 xhigh alone: 70% less cost, 64% less time, 62% fewer output tokens, 9 of 9 runs passed" width="760">
</picture>

**Same 9/9 pass rate as Opus 5.5 xhigh.**

<sub>Real FastAPI repo, 3 tasks by the bossy author, 3 runs each. Measured 2026-12-12, not rerun since the 2026-12-13 orchestrator changes. Cost 0.30x of Opus 5.5 xhigh alone, 95% interval [0.22, 0.37]. [Method and data](evals-cost/RESULTS.md#pinned-lead--d1466c001) · [Honest numbers](evals-cost/HONEST-NUMBERS.md).</sub>

<sub>In these runs the boss ran on Sonnet 5.5 at effort medium.</sub>

**One command is all you need:** `/bossy:orchestrate <request>`

**[Install](#install)** · [How it works](#how-it-works) · [Status line](#status-line) · [All numbers](#numbers) · [FAQ](#faq)

</div>

---

<img src="site/demo.svg" alt="Terminal demo: bossy on Sonnet 5.5 does a rename and a title limit itself and calls no Opus worker" width="640">

## Before and after

Each row shows Opus 5.5 xhigh alone, the highest setting bossy picks by itself, then bossy in bold. Both run the same task; each number is the mean of 3 runs.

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

Restart Claude Code on Sonnet at effort medium with `claude --model sonnet --effort medium`, then give the boss a job: `/bossy:orchestrate <request>`.
Keep that model all session: [a switch costs more](docs/how-it-works.md#why-the-boss-keeps-your-model).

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

It builds clear work right away and writes a plan only when the work outlasts one session.

How the boss picks a model: [docs/how-it-works.md](docs/how-it-works.md).
Modes, settings and the spend report: [docs/settings.md](docs/settings.md).

## Status line

<img src="site/statusline.svg" alt="Claude Code status line with the bossy line: the BOSSY badge, the session cost and the last turn's cost" width="640">

Shows that bossy is on, what this session cost so far and what your last turn cost.
Costs are list-price estimates, not your bill.
`/bossy line on` sets it in `~/.claude/settings.json`.
If you already have a status line, bossy keeps it and adds its line below.
`/bossy line off` hides it.

## Commands

| Command | What it does |
|---|---|
| [`/bossy:orchestrate`](skills/orchestrate/SKILL.md) | **The only one you need.** Leads one request on your session's model and gives each worker the cheapest model that fits |
| [`/bossy:spec`](skills/spec/SKILL.md) | Optional: writes a plan file without building it |
| [`/bossy:build`](skills/build/SKILL.md) | Optional: runs a plan file that already exists |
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
| [reviewer](agents/reviewer.md) | Looks for bugs in big or risky changes |

<a id="numbers"></a>

## All numbers

| bossy costs | Compared with | Passed |
|---|---|---|
| **0.30x** | Opus 5.5 xhigh alone | 9/9 vs 9/9 |
| **0.53x** | Opus 5.5 medium alone | 9/9 vs 9/9 |

### Lead models on 9 fixes from real sessions

| Lead | Passed | Cost of 18 runs | Cost per passed run | bossy-sonnet costs |
| --- | --- | --- | --- | --- |
| bossy, Sonnet 5.5 medium lead | 16/18 | $3.91 | $0.24 [0.13, 0.39] | |
| Sonnet 5.5 medium alone | 16/18 | $2.29 | $0.14 [0.09, 0.23] | 1.71x [1.36, 2.19] |
| Opus 5.5 medium alone | 16/18 | $5.59 | $0.35 [0.21, 0.57] | 0.70x [0.58, 0.84] |
| bossy, Opus 5.5 medium lead | 15/18 | $7.64 | $0.51 [0.29, 0.85] | 0.48x [0.40, 0.54] |

bossy here passed as often as Sonnet 5.5 medium alone and cost more; a bossy Opus lead cost about twice the Sonnet lead and passed no more often.
Limits: 2 runs per case and 9 cases, so a pass rate is only a rough sign; costs are list prices as `claude` reports them.

### It remembers what you agreed last session

We split a change to 40 modules over two sessions. The second one started with no memory of the first.
bossy finished the job correctly in 3 of 3 runs. Sonnet 5.5 high alone managed 0 of 3.
The main reason: bossy had written down a version number agreed in the first session, and Sonnet alone missed it.

### It costs less than plan mode

On three one-session tasks bossy cost 0.47x to 0.58x of plan mode (`opusplan`).

| One-session task | Cost vs plan mode | bossy passed | Plan mode passed |
| --- | --- | --- | --- |
| Small fix | **0.58x** | 3/3 | 1/3 |
| Feature | **0.47x** | 2/2 | 2/2 |
| Large feature | **0.57x** | 2/2 | 2/2 |

The number after the slash is the number of runs counted; for the large feature, bossy's are the 2 runs after a fix to `/bossy:orchestrate`. We measured 1 task per size on 2026-12-16, with `/bossy:orchestrate` on Sonnet 5.5 at effort high, before `/bossy:spec` and `/bossy:build` were trimmed.

When bossy is not worth it, the 95% intervals and what is not measured yet: [Honest numbers](evals-cost/HONEST-NUMBERS.md). [Method and data](evals-cost/RESULTS.md#task-sizes-2026-12-16).

## FAQ

**Is the benchmark fair?**
All arms get the same tasks and graders. Tasks, graders, raw data and the rerun command are in [evals-cost/](evals-cost/).

**Does the author use it?**
Yes. In the 30 days to 2026-12-13 bossy routed 582 of the author's own tasks; 473 passed their checks.

**What is the judgment floor?**
Opus at medium effort: the lowest setting bossy allows for judgment work, such as a design or the check of finished work.
The bug review has no such floor: [its model follows the risk that the changed paths show](docs/how-it-works.md#the-bug-review).

**Why "bossy"?**
It takes your request, splits it up and tells three models what to do. Have you met it?

---

<div align="center">

**Install it. Get back to work.**

<sub>[Apache-2.0](LICENSE) · [Settings](docs/settings.md) · [Contributing](CONTRIBUTING.md) (`npm run check`) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)</sub>

</div>
