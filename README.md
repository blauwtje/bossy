<div align="center">

# bossy

**He does not do the work. He hands it out.**

Small job: the boss does it. Big job: the cheapest worker that can do it. Worker fails: the next one up.

[![quality](https://github.com/blauwtje/bossy/actions/workflows/quality.yml/badge.svg)](https://github.com/blauwtje/bossy/actions/workflows/quality.yml)

<table>
<tr>
<td align="center" width="33%"><h3>0.63x</h3>the cost of bare Claude Code<br><sub>4 eval cases, 3 runs per arm</sub></td>
<td align="center" width="33%"><h3>$0.332 vs $0.531</h3>summed mean cost per run<br><sub>list price, 2026-12-06</sub></td>
<td align="center" width="33%"><h3>11 of 12 vs 9 of 12</h3>runs with every grader passing<br><sub>bossy vs bare</sub></td>
</tr>
</table>

**[Install](#install) · [Who gets the job](#who-gets-the-job) · [Why it costs less](#why-it-costs-less) · [How it works](#how-it-works) · [Per case](#per-case) · [Skills and agents](#skills-and-agents)**

</div>

---

<table>
<tr>
<th width="50%">Bare Claude Code · $0.128</th>
<th width="50%">bossy · $0.073</th>
</tr>
<tr>
<td valign="top">

> One model, at your session's model and effort, does the whole task.

</td>
<td valign="top">

> The boss sees a small job with a known fix and a proof. He does it himself. No worker, no checker.

</td>
</tr>
</table>

**Same rename. 43% cheaper.** The `small-rename` case, mean of 3 runs each.

## Install

```text
/plugin marketplace add blauwtje/bossy
/plugin install bossy@blauwtje
```

Restart, then in a new session:

```text
/bossy:orchestrate <request>
```

It needs git and `bash` on `PATH`, and `node` 22 or newer.

<details>
<summary>Update or uninstall</summary>

Update: `claude plugin update bossy@blauwtje`, restart. Uninstall: `/plugin uninstall bossy@blauwtje`.

</details>

## Who gets the job

The start pair per kind of task. The outcome log can move it, and a failure sends it higher.

| Task | Who | Model | Effort |
|---|---|---|---|
| Small, known fix, no risk, automated proof | the boss himself | | |
| Find a file or a fact | [researcher](agents/researcher.md) | haiku | medium |
| Answer from the web or docs | [researcher](agents/researcher.md) | sonnet | medium |
| Build a task, or write a skill, agent or doc | [builder](agents/builder.md) | sonnet | high |
| Build a hard script or hook | [builder](agents/builder.md) | opus | high |
| Check the finished work | fresh [checker](agents/checker.md) | opus | medium |

The full table is in [agents/orchestrator.md](agents/orchestrator.md).

## Why it costs less

- **Small job, no worker.** The boss does it and runs its proof.
- **Cheapest pair first.** A worker goes higher only after a failure with a complete brief.
- **Small diff, no checker.** At most 3 files and 40 changed lines, with no security or stored-format change.
- **Empty context per worker.** Each gets a short brief, not the whole session.

## How it works

```text
request
  |
  v
split into small tasks, each with a goal and a proof
  |
  v
band each task, 0 to 3: solution unknown? no automated proof? over 3 files or 40 lines?
  |
  +-- band 0, no risk --> boss does it, runs the proof
  |
  +-- the rest ---------> worker on the cheapest model and effort that fits
                            |
                            +-- fails with a gap in the brief or setup --> fix it, retry the same pair
                            +-- fails with a complete brief ------------> retry on a higher pair
  |
  v
every task DONE and runtime behaviour changed --> fresh checker runs every proof
  |   (small, low-risk diff: the orchestrator runs the proofs itself)
  |
  v
report: DONE or BLOCKED, with the pair each task ran on
```


## Per case

Mean cost per run, 3 runs per arm, list price (2026-12-06):

| Case | Bare | bossy | Runs with every grader passing, bare / bossy |
|---|---|---|---|
| build-dependent-tests | $0.146 | $0.088 | 3/3 / 3/3 |
| small-importer-skip | $0.161 | $0.100 | 3/3 / 3/3 |
| small-quote-style | $0.097 | $0.072 | 0/3 / 2/3 |
| small-rename | $0.128 | $0.073 | 3/3 / 3/3 |
| **Sum** | **$0.531** | **$0.332** | |

Limits: 4 small cases, 3 runs per arm. Larger tasks are not measured.

## Skills and agents

| Skill | What it does |
|---|---|
| [spec](skills/spec/SKILL.md) | Turns a request into a brief of decisions and tasks that each carry a proof command. |
| [build](skills/build/SKILL.md) | Builds a planned change task by task, each proof seen failing then passing. |
| [orchestrate](skills/orchestrate/SKILL.md) | Starts the boss in the open session, as `/bossy:orchestrate`. |

The [orchestrator](agents/orchestrator.md) is the boss. It routes work to the [builder](agents/builder.md) and [researcher](agents/researcher.md) and has the [checker](agents/checker.md) judge the result. It runs on Opus at your session's effort. Start it with:

- `/bossy:orchestrate <request>` in the open session
- `claude --agent bossy:orchestrator` for a whole session
- `"agent": "bossy:orchestrator"` in your settings, so plain `claude` starts it

bossy ships only what beat plain Claude Code in evals: three skills, four agents and the rules the skills read. It has no hooks.

---

<div align="center">

**He does the small jobs. He orders the rest. You pay less.**

<sub>[CONTRIBUTING.md](CONTRIBUTING.md) · [CHANGELOG.md](CHANGELOG.md) · [MIT](LICENSE)</sub>

</div>
