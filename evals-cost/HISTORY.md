# Weekly bench history

One row per week, added after the weekly bench in [CONTRIBUTING.md](../CONTRIBUTING.md#bench-rule). Ratios are bossy over the bare arm, geometric mean with a 95% bootstrap interval. Judgment floor is the `orchestrate-judgment-direct-*` cases that sent an Agent call on Opus, as k of n. The compare column is the `node scripts/bench.mjs compare` verdict and the cases won and lost against last week.

| Date | bossy version | Cost vs Sonnet 5.5 medium | Cost vs Opus 5.5 xhigh | Passes | Judgment floor | Compare vs last week |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-12 | 3.1.2 | 1.09x [1.05, 1.13] | 0.30x [0.22, 0.37] | 9 of 9 | not measured | not measured |

The 2026-12-12 row is run `20261212T232457Z-leads` (see "Pinned lead @ d1466c001" in [RESULTS.md](RESULTS.md)).
