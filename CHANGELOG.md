# Changelog

Versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). A
skill's trigger, a skill or agent name, and the `bossy:` namespace are the public
surface: renaming or removing one is a breaking change, adding one is a minor
release, and a body rewrite that keeps the trigger is a patch.
Start the line of a breaking change with `Breaking:`.

## Unreleased

### Changed

- A release no longer skips the numbers used before the restart, so 1.1.0 and 2.0.0 can come again.
- Route memory reads a kind name as it stands. A kind name that no longer exists gets the default route from `pick`, an error from `next`, and no floor from a saved correction.
- The bench counts only `Agent` calls, because Claude Code no longer writes `Task` calls.

### Removed

- `/bossy:gain --details` drops the subagent runs line and `BOSSY_TELEMETRY`, because nothing writes that log any more.
- A hook can no longer return an error text or an exit code, because no bossy hook did.
- The gate no longer searches for a tier name that bossy stopped using.
- The site drops three style rules that no element used.

## 1.0.1 - 2026-12-15

### Highlights

- **The version numbers start again at 1.0.1.** **bossy itself works the same as 6.0.0.** **Update as usual with `claude plugin update bossy@blauwtje`.**

### Changed

- The version numbers and this changelog start again after 6.0.0; the first number is 1.0.1, because 1.0.0 was used in November.
- A release raises the first number only for a line under `## Unreleased` that starts with `Breaking:`; before, every `### Removed` heading did, so one removed internal check gave 6.0.0.

### Fixed

- `package-lock.json` names the license Apache-2.0, as `LICENSE` does; it still said MIT.
