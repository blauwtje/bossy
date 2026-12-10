<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/logo-dark.svg">
  <img src="site/logo.svg" alt="bossy logo: a cow boss in a suit and tie next to the word bossy" width="360">
</picture>

# Sit down, Senior. That's an Intern job.

**bossy runs the job on cheaper models and calls Opus only when it must. Built for Opus users.**

[![quality](https://github.com/blauwtje/bossy/actions/workflows/quality.yml/badge.svg)](https://github.com/blauwtje/bossy/actions/workflows/quality.yml)
[![release](https://img.shields.io/github/v/release/blauwtje/bossy?style=flat-square&color=111111)](https://github.com/blauwtje/bossy/releases)
[![license](https://img.shields.io/badge/license-MIT-111111?style=flat-square)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-C2410C?style=flat-square)](#install-in-30-seconds)

<table>
<tr>
<td align="center" width="25%"><h3>41% cheaper</h3>than Claude Code on Opus 5.5 high<br><sub>18 tasks, 3 runs each; bossy started on Sonnet 5.5</sub></td>
<td align="center" width="25%"><h3>52 of 54 vs 47 of 54</h3>runs passing every check, bossy vs Claude<br><sub>3 of 18 tasks differ: too few to call a difference</sub></td>
<td align="center" width="25%"><h3>18 of 18</h3>tasks cheaper than Claude</td>
<td align="center" width="25%"><h3>46% cheaper</h3>per passing run than Claude</td>
</tr>
</table>

**[Install](#install-in-30-seconds)** · [How it works](#how-it-works) · [Numbers](#numbers) · [FAQ](#faq)

</div>

---

<table>
<tr>
<th width="50%">Claude Code alone · $0.18</th>
<th width="50%">bossy · $0.10</th>
</tr>
<tr>
<td valign="top">

> Opus reads 120 modules to find every caller.

</td>
<td valign="top">

> The boss (Sonnet) searches and answers itself. No Opus at all.

</td>
</tr>
</table>

**On this task, both pass every check. "You don't send the Senior to find a file."**

## Install in 30 seconds

Start `/bossy:orchestrate` in a fresh session (`/clear`), because each model, and on most models each effort level, has its own prompt cache, so a switch makes the next request read the whole history uncached.

With an API key or a cloud provider, set `promptCacheTtl` and `subagentPromptCacheTtl` to `1h` in settings (Claude Code v2.1.242 or newer); a 1-hour cache write costs 2 times base input instead of 1.25 times. A subscription already gives the main conversation 1 hour within plan usage.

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

Seven hooks: a session in a git repo with 10 or more code files starts with a map of its exported symbols and test command (`BOSSY_REPO_MAP=0` turns it off), a subagent waits at most 2 minutes on a shell command, and every session in a git repo, plus each `bossy:builder`, must pass a test, check or build after its last code change before it stops (`BOSSY_ALWAYS_ON=0` keeps that to bossy sessions). The same tool call failing twice with no edit in between gets a note to stop retrying (`BOSSY_ALWAYS_ON=0` turns it off), a `bossy:*` subagent call without a route model, effort or reply budget gets one note per 5-second batch, and each `bossy:*` subagent appends its model, tokens, cost and turns to `~/.claude/agent-memory/orchestrator/telemetry.jsonl`. At most every 6 hours, session end audits your local transcripts into `~/.claude/bossy/ledger.csv` without calling a model, and a measured setup waste shows once at the next start (`BOSSY_AUDIT=0` turns it off); `/bossy:gain` lists them. No config. Your repo and model settings stay yours.

Claude Code only. Needs `git`, `bash` on `PATH`, and `node` 22+.

## How it works

<img src="site/demo.svg" alt="Terminal demo: bossy does a small rename itself, 41% cheaper than Claude on this task, then hands a dark mode toggle to the Intern (Haiku), the Junior (Sonnet) and the Senior (Opus), who passes it" width="640">

| Tier | Model | Gets | The boss says |
|---|---|---|---|
| Intern | Haiku | Finding files and facts | *"Intern, go find it."* |
| Junior | Sonnet | Building it, and proving it works | *"Junior, build it. Prove it."* |
| Senior | Opus | Hard bugs, security, big checks | *"Fine. Call the Senior."* |

- Small fix: the boss does it.
- Bigger job: the cheapest worker that fits.
- A check fails: one tier up.

Most jobs stay with the boss: 14 of 18 tasks needed no worker.

<details>
<summary>The rules in full</summary>

- A small fix is up to 40 lines, with no security or data-loss risk. It gets no worker and no checker.
- Everything else gets a runnable check.
- Past verdicts go to a local log at `~/.claude/agent-memory/orchestrator/`. Delete it to reset.
- Each worker gets a short brief in a fresh context.
- Full routing and escalation rules: [agents/orchestrator.md](agents/orchestrator.md).

</details>

## Numbers

<sub>Measured at list prices on 2026-12-10 with Claude Code 2.1.341. Next runs are pre-registered in [#131](https://github.com/blauwtje/bossy/issues/131).</sub>

| Where bossy wins | Where it costs more |
|---|---|
| Every check passed on 16 of 18 tasks | 12% more total tokens than Opus, 44% more tokens than bare Sonnet 5.5 |
| 46% cheaper on a 12-file rename | No time claim: the time interval crosses 1.0x |
| 3% and 26% less on the two unknown-cause bugs (single cases, 3 runs each, no interval) | Two failed runs of 54: add-json-flag and small-quote-style |

**On Sonnet 5.5**, bossy costs 38% more per run, but 5% less per passing run than bare Sonnet. [Why use it anyway?](#faq)

Passive mode on bare Sonnet: 51 of 54 runs passed every check against 36 of 54, 22% less per passing run. It costs 11% more per run, and pass counts differ on 5 of 18 tasks, too few to call a difference.

<details>
<summary>All numbers, failures and limits</summary>

**100% fewer Opus tokens** over all 18 tasks. That figure comes from the start model, not from bossy cutting Opus use: this bossy run started on Sonnet 5.5 and used no Opus at all.

**Failed runs**
- bare Opus: 7 of 54 (7 no passing test run)
- bossy: 2 of 54 (1 no passing test run, 1 wrong code)

**Not measured yet:** large refactors, other start models, a start from a long session.

<sub>The before/after above is large-find-callers: 49% cheaper (dollars are the median per run). Full table, method and rerun command: [evals-cost/](evals-cost/).</sub>

</details>

<details>
<summary>Use it in every session</summary>

Start with `claude --agent bossy:orchestrator`, or set `"agent": "bossy:orchestrator"` in your settings. The boss runs on Opus 5.5, effort medium for full open sessions and planning, whereas `/bossy:orchestrate` runs single bounded requests on Sonnet 5.5, effort medium (as in the benchmark). Run `/clear` before switching to `/bossy:orchestrate` from a long Opus session so the cache does not re-read history uncached.

</details>

<details>
<summary>All commands</summary>

| Command or agent | What it does |
|---|---|
| `/bossy:orchestrate <request>` ([skill](skills/orchestrate/SKILL.md)) | Plans and runs one request. The boss runs on Sonnet 5.5, effort medium, as in the benchmark |
| `/bossy:spec <request>` ([skill](skills/spec/SKILL.md)) | Turns a request into decisions and tasks with runnable checks |
| `/bossy:build <plan>` ([skill](skills/build/SKILL.md)) | Runs a plan task by task, seeing each check fail then pass |
| `/bossy:gain` ([skill](skills/gain/SKILL.md)) | Shows measured spend, token split, subagent replies and up to 3 setup fixes |
| [orchestrator](agents/orchestrator.md) | Splits work and picks tiers |
| [researcher](agents/researcher.md) | Reads many files, answers from the web or docs |
| [builder](agents/builder.md) | Writes code, skills, agents, docs, scripts and hooks |
| [checker](agents/checker.md) | Runs every proof on big changes with fresh eyes |

</details>

<details id="faq">
<summary>FAQ</summary>

**Why not just use Sonnet?**
Bare Sonnet passed every check in 36 of 54 runs, bossy in 52 of 54. It showed a passing test after its edit in 27 of 42 checked runs; bossy showed one in 41.

**Is the benchmark fair?**
Both arms get the same tasks and graders. Tasks, graders and the rerun command are in [evals-cost/](evals-cost/). Raw data too.

**Does it make tiny edits pricier?**
No. Small known fixes stay with the boss. *"Not on my watch."*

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

**Install it. Get back to work.**

<sub>[MIT](LICENSE) · [Contributing](CONTRIBUTING.md) (`npm run check`) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)</sub>

</div>
