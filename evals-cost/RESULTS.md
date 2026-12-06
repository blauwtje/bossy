Start: claude-opus-5-5 high in both arms. bossy lead: claude-sonnet-5-5. 16 cases, 3 runs per arm, 2026-12-06, claude 2.1.337

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes bossy | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| add-discount-feature | 5% saved | 100% saved | 3% more | 41% saved | 3 of 3 | 3 of 3 | 0 |
| add-email-validation | 4% saved | 100% saved | 25% saved | 47% saved | 3 of 3 | 3 of 3 | 0 |
| add-json-flag | 29% more | 100% saved | 14% saved | 40% saved | 1 of 3 | 3 of 3 | 0 |
| build-dependent-tests | 54% more | 100% saved | 3% more | 36% saved | 3 of 3 | 3 of 3 | 0 |
| change-config-default | 10% more | 100% saved | 14% saved | 40% saved | 3 of 3 | 3 of 3 | 0 |
| extract-helper | 72% more | 100% saved | 53% more | 22% saved | 3 of 3 | 3 of 3 | 0 |
| find-and-answer | 141% more | 100% saved | 123% more | 18% saved | 0 of 3 | 1 of 3 | 640 |
| fix-pagination-bug | 97% more | 44% saved | 164% more | 31% more | 3 of 3 | 3 of 3 | 682 |
| fix-sort-diagnosis | 48% more | 73% saved | 5% more | 16% saved | 2 of 3 | 3 of 3 | 698 |
| small-dead-export | 34% more | 100% saved | 11% more | 33% saved | 3 of 3 | 3 of 3 | 0 |
| small-default-param | 70% more | 100% saved | 39% more | 23% saved | 3 of 3 | 3 of 3 | 0 |
| small-docs-update | 19% more | 100% saved | 2% saved | 38% saved | 3 of 3 | 3 of 3 | 0 |
| small-importer-skip | 23% more | 100% saved | 19% saved | 41% saved | 3 of 3 | 3 of 3 | 0 |
| small-quote-style | 37% more | 100% saved | 16% more | 33% saved | 0 of 3 | 3 of 3 | 0 |
| small-rename | 22% more | 100% saved | 55% more | 28% saved | 3 of 3 | 3 of 3 | 0 |
| small-typo-message | 4% saved | 100% saved | 20% saved | 38% saved | 3 of 3 | 3 of 3 | 0 |
| pooled | 36% more | 95% saved | 15% more | 30% saved | 39 of 48 | 46 of 48 | 698 |

MET

How this table was made: the bossy arm is one `--arm bossy` run (3 runs per case, `--jobs 4`, so the time column is less exact). The bare arm is the earlier run of the same day for 14 cases and a bare rerun of `extract-helper` and `fix-pagination-bug`, whose graders had a broken header in that run. `find-and-answer` fails in both arms because its `tests-pass` grader asks for a test run in a read-only task. Earlier bossy runs on the same day, with slightly different rule wording, passed `small-importer-skip` 2 of 3 twice: the lead hit the 8-turn limit after repeating test runs, and the final wording fixed that (8 of 8 in a separate check).
