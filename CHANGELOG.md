# Changelog

Versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). A
skill's trigger, a skill or agent name, and the `bossy:` namespace are the public
surface: renaming or removing one is a breaking change, adding one is a minor
release, and a body rewrite that keeps the trigger is a patch.
Start the line of a breaking change with `Breaking:`.

## Unreleased

### Highlights

- **The version numbers start again at 1.0.1.** **bossy itself works the same as 6.0.0.** **Update as usual with `claude plugin update bossy@blauwtje`.**

### Changed

- The version numbers and this changelog start again after 6.0.0; the first number is 1.0.1, because 1.0.0 was used in November.
- A release raises the first number only for a line under `## Unreleased` that starts with `Breaking:`; before, every `### Removed` heading did, so one removed internal check gave 6.0.0.
- A release skips every number used before the restart, because Claude Code keeps the old files of that number in its cache and would run those.

### Fixed

- `package-lock.json` names the license Apache-2.0, as `LICENSE` does; it still said MIT.
