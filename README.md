<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" alt="exo" width="280">
  </picture>
</p>

# exo

<p align="center">
  <strong>exo makes Claude Code prove its work runs before it says done.</strong>
</p>

<p align="center">
  <a href="https://github.com/blauwtje/exo/actions/workflows/quality.yml"><img src="https://github.com/blauwtje/exo/actions/workflows/quality.yml/badge.svg" alt="quality"></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/demo-dark.svg">
    <img src="assets/demo-light.svg" alt="An exo session: exo:diagnose shows the discount test fail, fixes one line, shows both tests pass and commits the fix" width="860">
  </picture>
  <br>
  <em>A real run: <code>/exo:diagnose</code> shows the discount test fail, fixes one line, shows both tests pass and commits. Quoted from the log, shortened.</em>
</p>

Claude says it is done, but the test never ran. exo is built on one rule:

> **Nothing counts as done until you have seen it run.**

## Install

It needs git and `bash` on `PATH`, and `node` 22 or newer. In Claude Code, run these, then restart:

```text
/plugin marketplace add blauwtje/exo
/plugin install exo@blauwtje
```

Then type `/agents` in a new session to see the agents.

<details>
<summary>Update or uninstall</summary>

Update: `claude plugin update exo@blauwtje`, restart. Uninstall: `/plugin uninstall exo@blauwtje`.

</details>

## Agents

The [builder](agents/builder.md) and [researcher](agents/researcher.md) agents take work from the [orchestrator](agents/orchestrator.md), which does small tasks itself, routes the rest to them and has the [checker](agents/checker.md) judge it.

Start it with `claude --agent exo:orchestrator`, or set `"agent": "exo:orchestrator"` in your settings so plain `claude` starts it. It runs on Opus at your session's effort.

## More

Work on exo: [CONTRIBUTING.md](CONTRIBUTING.md). Releases: [CHANGELOG.md](CHANGELOG.md). License: [MIT](LICENSE).
