<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/logo-dark.svg">
  <img src="site/logo.svg" alt="bossy logo: a cow boss in a suit and tie next to the word bossy" width="360">
</picture>

# Sit down, Senior. That's an Intern job.

**bossy hands each job to the cheapest Claude model above the judgment floor and calls Opus only when it must.**

[![quality](https://github.com/blauwtje/bossy/actions/workflows/quality.yml/badge.svg)](https://github.com/blauwtje/bossy/actions/workflows/quality.yml)
[![release](https://img.shields.io/github/v/release/blauwtje/bossy?style=flat-square&color=111111)](https://github.com/blauwtje/bossy/releases)
[![license](https://img.shields.io/badge/license-MIT-111111?style=flat-square)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-C2410C?style=flat-square)](#install-in-30-seconds)

<table>
<tr>
<td align="center" width="25%"><h3>41% cheaper</h3>than Claude Code alone on Opus 5.5 high<br><sub>18 tasks, 3 runs each; bossy started on Sonnet 5.5</sub></td>
<td align="center" width="25%"><h3>46% cheaper</h3>per passing run</td>
<td align="center" width="25%"><h3>18 of 18</h3>tasks cheaper</td>
<td align="center" width="25%"><h3>Works with no setup</h3>no command needed<br><sub>Sonnet 5.5 medium, hooks only: 51 of 54 runs passing every check against 36 of 54; too few tasks differ to call a difference</sub></td>
</tr>
</table>

**[Install](#install-in-30-seconds)** · [How it works](#how-it-works) · [Benchmarks](#numbers) · [FAQ](#faq)

</div>

---

<img src="site/bench-savings.svg" alt="Bar chart: bossy against Claude Code alone on Opus 5.5 high, 18 tasks, 3 runs each, cost 41% less" width="720">

**large-find-callers: 49% cheaper, 0 Opus tokens.** Claude Code alone on Opus 5.5 high reads about 120 modules to find every caller; bossy, started on Sonnet 5.5, finds them without Opus. Both pass every check.

<img src="site/demo.svg" alt="Terminal demo: bossy does a small rename itself, 41% cheaper than Claude on this task, then hands a dark mode toggle up the tiers to the Senior (Opus), who passes it" width="640">

## Install in 30 seconds

```text
/plugin marketplace add blauwtje/bossy
/plugin install bossy@blauwtje
```

Restart Claude Code, then give the boss a job:

```text
/bossy:orchestrate add a dark mode toggle to the settings page
```

Claude Code only. Needs `git` and `node` 22+.

<details>
<summary>Settings &amp; opt-outs</summary>

Start `/bossy:orchestrate` in a fresh session (`/clear`), because each model, and on most models each effort level, has its own prompt cache, so a switch makes the next request read the whole history uncached.

| Variable | Effect |
|---|---|
| `BOSSY_REPO_MAP=0` | No repo map at session start |
| `BOSSY_ALWAYS_ON=0` | Loop breaker off |
| `BOSSY_AUDIT=0` | No session-end audit into `~/.claude/bossy/ledger.csv` and no setup note at start |
| `BOSSY_HOME=<dir>` | `/bossy:gain` measures context weight under that home instead of your own |
| `BOSSY_TELEMETRY=<path>` | Reads the subagent log from there instead of `~/.claude/agent-memory/orchestrator/telemetry.jsonl` |

To use the boss in every session, start with `claude --agent bossy:orchestrator`, or set `"agent": "bossy:orchestrator"` in your settings. The boss runs on Opus 5.5, effort medium for full open sessions and planning. `/bossy:orchestrate` runs single bounded requests on Sonnet 5.5, effort medium (as in the benchmark), but only for the turn in which you type it; later turns use the session model. Run `/clear` before switching to `/bossy:orchestrate` from a long Opus session so the cache does not re-read history uncached.

</details>

## Works out of the box

| Feature | What it does |
|---|---|
| Repo map on start | Lists exported symbols and the test command |
| Loop breaker on repeat failures | The same call failing twice gets a note |
| `/bossy:gain` | Measured spend, token split, up to 3 setup fixes and a Context weight block (est. tokens per always-loaded CLAUDE.md or rule file and the skill catalogue, duplicate paragraphs, shadowed skills; MCP schemas not measured) |

6 hook entries over 6 scripts in [hooks/hooks.json](hooks/hooks.json); none runs on a successful Read, Edit, Write, Grep or Glob, and one runs per successful Bash call: it caps a subagent's shell wait at 2 minutes (about 20 ms, median of 15 timed runs).

```text
bossy gain: measured from your local Claude Code transcripts and bossy logs.
Sessions: 455 main, 2446 subagent transcripts, 2026-11-10 to 2026-12-10
Tokens: cache write 219,966,224 (5%), cache read 4,444,907,033 (94%), input 143,328 (0%), output 53,065,191 (1%)
Subagent runs: 5 logged, largest single reply 4,109 tokens
Routed tasks: 547 (58 brief-fail, 441 pass, 14 env-fail, 34 model-fail)
```

<a id="how-it-works"></a>

## How /bossy:orchestrate works

| Tier | Model | Gets | The boss says |
|---|---|---|---|
| Intern | Haiku | Finding files and facts | *"Intern, go find it."* |
| Junior | Sonnet | Building it, and proving it works | *"Junior, build it. Prove it."* |
| Senior | Opus | Hard bugs, security, big checks | *"Fine. Call the Senior."* |

- Small fix: the boss does it.
- Bigger job: the cheapest worker above the judgment floor (judgment work gets Opus, no build gets Haiku); a failed check goes one tier up.
- Most jobs stay with the boss: 14 of 18 tasks needed no worker.

<details>
<summary>The rules in full</summary>

- A small fix is up to 40 lines, with no security or data-loss risk. It gets no worker and no checker.
- Everything else gets a runnable check.
- Past verdicts (`pass`, `model-fail`, `brief-fail`, `env-fail`, or `accepted-risk` with `--cause`, which never counts as a pass) go to a local log at `~/.claude/agent-memory/orchestrator/`. Delete it to reset.
- Each worker gets a short brief in a fresh context.
- Each `bossy:*` subagent call without a route model, effort or reply budget gets one note per 5-second batch.
- Full routing and escalation rules: [agents/orchestrator.md](agents/orchestrator.md).

</details>

<a id="numbers"></a>

## Benchmarks

<sub>Measured at list prices on 2026-12-10 with Claude Code 2.1.341, before the judgment floor. Next runs are pre-registered in [#131](https://github.com/blauwtje/bossy/issues/131).</sub>

| Baseline · bossy mode | Cost | Cost per passing run | Tokens | Runs passing every check |
|---|---|---|---|---|
| Opus 5.5 high · `/bossy:orchestrate` | 41% less | 46% less | 12% more | 52 of 54 vs 47 of 54 |
| Opus 5.5 high · hooks only | 13% more | 6% more | 17% more | 50 of 54 vs 47 of 54 |
| Sonnet 5.5 medium · hooks only | 11% more | 22% less | 24% more | 51 of 54 vs 36 of 54 |
| Sonnet 5.5 medium · `/bossy:orchestrate` | 38% more | 5% less | 44% more | 52 of 54 vs 36 of 54 |

Each row is bossy against Claude Code alone on the baseline model and effort; pass counts are bossy vs alone. Full tables: [evals-cost/RESULTS.md](evals-cost/RESULTS.md) (Opus) and [evals-cost/RESULTS-sonnet.md](evals-cost/RESULTS-sonnet.md) (Sonnet).

<details>
<summary>Methodology, limits &amp; honest caveats</summary>

**Pass counts**
- Opus 5.5 high · `/bossy:orchestrate`: pass counts differ on 3 of 18 tasks, too few to call a difference (sign test p = 0.25).
- Opus 5.5 high · hooks only: pass counts differ on 5 of 18 tasks, too few to call a difference (sign test p = 1).
- Sonnet 5.5 medium · hooks only: pass counts differ on 5 of 18 tasks, too few to call a difference (sign test p = 0.0625).
- Sonnet 5.5 medium · `/bossy:orchestrate`: pass counts differ on 7 of 18 tasks, too few to call a difference (sign test p = 0.125).
- Every check passed on 16 of 18 tasks with `/bossy:orchestrate` against Opus.
- On Sonnet 5.5 medium, bare Sonnet showed a passing test after its edit in 27 of 42 checked runs; bossy showed one in 41.

**Failed runs** against Opus
- bare Opus: 7 of 54 (7 no passing test run)
- bossy: 2 of 54 (1 no passing test run, 1 wrong code)

**Cost and time**
- No time claim: the time interval crosses 1.0x.
- **100% fewer Opus tokens** over all 18 tasks. That figure comes from the start model, not from bossy cutting Opus use: this bossy run started on Sonnet 5.5 and used no Opus at all.
- 46% cheaper on a 12-file rename.
- The two unknown-cause bugs cost 3% and 26% less (single cases, 3 runs each, no interval).

**Not measured yet:** large refactors, other start models, a start from a long session. The bossy author wrote the tasks and their graders. Method and rerun command: [evals-cost/](evals-cost/).

</details>

<details>
<summary>All commands</summary>

| Command or agent | What it does |
|---|---|
| `/bossy:orchestrate <request>` ([skill](skills/orchestrate/SKILL.md)) | Plans and runs one request. The boss runs on Sonnet 5.5, effort medium, as in the benchmark |
| `/bossy:spec <request>` ([skill](skills/spec/SKILL.md)) | Turns a request into decisions and tasks with runnable checks; runs `scripts/cover.mjs <plan> --proofs` to flag proofs that cannot fail (`true`, `:`, `exit 0`, a lone `echo`) |
| `/bossy:build <plan>` ([skill](skills/build/SKILL.md)) | Runs a plan task by task, seeing each check fail then pass; runs `cover.mjs <plan> --proofs` first |
| `/bossy:gain` ([skill](skills/gain/SKILL.md)) | Shows measured spend, token split, subagent replies and up to 3 setup fixes |
| [orchestrator](agents/orchestrator.md) | Splits work and picks tiers |
| [researcher](agents/researcher.md) | Reads many files, answers from the web or docs |
| [builder](agents/builder.md) | Writes code, skills, agents, docs, scripts and hooks |
| [checker](agents/checker.md) | Runs every proof on big changes with fresh eyes; runs `cover.mjs <plan> --base <ref> --task <n>`, which prints NO RULE for files outside that task |

</details>

<details id="faq">
<summary>FAQ</summary>

**Why not just use Sonnet?**
On Sonnet, both rows under [Benchmarks](#numbers) cost more per run than bare Sonnet, and their cost intervals lie above 1.0x. They passed more runs, but too few tasks differ: too few to call a difference.

**Is the benchmark fair?**
Both arms get the same tasks and graders. Tasks, graders and the rerun command are in [evals-cost/](evals-cost/). Raw data too.

**Does it make tiny edits pricier?**
Against Claude Code alone on Opus 5.5 high, no: every small task cost less. Against bare Sonnet 5.5 medium, yes: each small task cost more per run.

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
