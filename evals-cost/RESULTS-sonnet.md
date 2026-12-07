Start: bare claude-sonnet-5-5 medium, bossy claude-opus-5-5 high. bossy lead: claude-sonnet-5-5. 18 cases, 3 runs per arm, 2026-12-07, 2026-12-06, claude 2.1.337

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes bossy | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| add-discount-feature | 86% more | n/a | 59% more | 58% more | 1 of 3 | 3 of 3 | 0 |
| add-email-validation | 32% more | n/a | 12% more | 32% more | 3 of 3 | 3 of 3 | 0 |
| add-json-flag | 43% more | n/a | 22% more | 36% more | 2 of 3 | 3 of 3 | 0 |
| build-dependent-tests | 52% more | n/a | 71% more | 48% more | 0 of 3 | 3 of 3 | 0 |
| change-config-default | 98% more | n/a | 53% more | 57% more | 1 of 3 | 3 of 3 | 0 |
| extract-helper | 82% more | n/a | 47% more | 45% more | 0 of 3 | 3 of 3 | 0 |
| find-and-answer | 17% more | n/a | 12% more | 28% more | 3 of 3 | 3 of 3 | 0 |
| fix-pagination-bug | 103% more | n/a | 293% more | 208% more | 3 of 3 | 3 of 3 | 708 |
| fix-sort-diagnosis | 100% more | n/a | 322% more | 227% more | 3 of 3 | 3 of 3 | 630 |
| large-find-callers | 45% more | n/a | 30% more | 39% more | 3 of 3 | 3 of 3 | 0 |
| large-rename-option | 17% more | n/a | 3% more | 25% more | 3 of 3 | 3 of 3 | 0 |
| small-dead-export | 32% more | n/a | 6% more | 31% more | 3 of 3 | 3 of 3 | 0 |
| small-default-param | 138% more | n/a | 68% more | 56% more | 0 of 3 | 3 of 3 | 0 |
| small-docs-update | 66% more | n/a | 27% more | 51% more | 3 of 3 | 3 of 3 | 0 |
| small-importer-skip | 25% more | n/a | 3% more | 30% more | 3 of 3 | 3 of 3 | 0 |
| small-quote-style | 126% more | n/a | 74% more | 61% more | 0 of 3 | 3 of 3 | 0 |
| small-rename | 144% more | n/a | 95% more | 77% more | 0 of 3 | 3 of 3 | 0 |
| small-typo-message | 145% more | n/a | 106% more | 77% more | 0 of 3 | 3 of 3 | 0 |
| pooled | 68% more | n/a | 67% more | 64% more | 31 of 54 | 54 of 54 | 708 |

Cost per passing run: bossy 6% less than bare

Failed runs, from each run's graders: bare Sonnet 5.5 medium failed 23 of 54. In 20 the only failed check was that no passing test run was seen after the edit, and in 3 (build-dependent-tests) the only failed check was that the run made no commit; every check except those two passed in all 54. bossy failed none.

Raw data: the usage.json of the bare Sonnet 5.5 run was not kept and no longer exists, so this file is its only record. The usage.json of every bench run still on disk on 2026-12-07 is in `evals-cost/data/`.

Median of runs per case, bare / bossy = bossy-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)

| Case | Cost | Total tokens | Output tokens | Turns | Time |
| --- | --- | --- | --- | --- | --- |
| add-discount-feature | 0.0671 / 0.106 = 1.59x | 75300 / 141000 = 1.87x | 1450 / 2620 = 1.81x | 8 / 15 = 1.88x | 12 / 20 = 1.67x |
| add-email-validation | 0.0693 / 0.101 = 1.45x | 95800 / 138000 = 1.44x | 1330 / 2180 = 1.64x | 5 / 13 = 2.60x | 15 / 18 = 1.20x |
| add-json-flag | 0.078 / 0.103 = 1.31x | 98700 / 142000 = 1.43x | 1720 / 2100 = 1.22x | 14 / 18 = 1.29x | 13 / 17 = 1.31x |
| build-dependent-tests | 0.0624 / 0.0915 = 1.47x | 93100 / 136000 = 1.46x | 941 / 1770 = 1.88x | 9 / 11 = 1.22x | 11 / 20 = 1.82x |
| change-config-default | 0.0648 / 0.101 = 1.56x | 57200 / 119000 = 2.08x | 1340 / 2180 = 1.63x | 8 / 16 = 2.00x | 10 / 16 = 1.60x |
| extract-helper | 0.0685 / 0.102 = 1.49x | 77400 / 141000 = 1.82x | 1260 / 2080 = 1.65x | 10 / 13 = 1.30x | 11 / 16 = 1.45x |
| find-and-answer | 0.0583 / 0.0733 = 1.26x | 75400 / 87000 = 1.15x | 695 / 965 = 1.39x | 6 / 7 = 1.17x | 8 / 9 = 1.13x |
| fix-pagination-bug | 0.0555 / 0.168 = 3.02x | 73900 / 156000 = 2.11x | 582 / 3080 = 5.29x | 5 / 4 = 0.80x | 9 / 35 = 3.89x |
| fix-sort-diagnosis | 0.0603 / 0.197 = 3.26x | 92700 / 172000 = 1.86x | 827 / 4050 = 4.90x | 6 / 4 = 0.67x | 11 / 46 = 4.18x |
| large-find-callers | 0.0536 / 0.0766 = 1.43x | 55200 / 87500 = 1.59x | 715 / 1060 = 1.48x | 3 / 4 = 1.33x | 8 / 10 = 1.25x |
| large-rename-option | 0.0648 / 0.0784 = 1.21x | 79300 / 90700 = 1.14x | 764 / 920 = 1.20x | 5 / 5 = 1.00x | 11 / 11 = 1.00x |
| small-dead-export | 0.0626 / 0.0845 = 1.35x | 94400 / 132000 = 1.40x | 813 / 1260 = 1.55x | 8 / 11 = 1.38x | 10 / 12 = 1.20x |
| small-default-param | 0.0505 / 0.079 = 1.57x | 54700 / 130000 = 2.38x | 456 / 1010 = 2.21x | 4 / 10 = 2.50x | 6 / 11 = 1.83x |
| small-docs-update | 0.0713 / 0.102 = 1.44x | 96400 / 141000 = 1.47x | 1440 / 2190 = 1.52x | 9 / 14 = 1.56x | 14 / 17 = 1.21x |
| small-importer-skip | 0.0687 / 0.0874 = 1.27x | 113000 / 134000 = 1.18x | 1210 / 1450 = 1.20x | 8 / 10 = 1.25x | 14 / 13 = 0.93x |
| small-quote-style | 0.0489 / 0.0785 = 1.60x | 54200 / 129000 = 2.38x | 412 / 1030 = 2.51x | 3 / 9 = 3.00x | 6 / 11 = 1.83x |
| small-rename | 0.0495 / 0.0872 = 1.76x | 54500 / 132000 = 2.43x | 367 / 1530 = 4.17x | 3 / 12 = 4.00x | 7 / 13 = 1.86x |
| small-typo-message | 0.0478 / 0.085 = 1.78x | 54200 / 133000 = 2.45x | 346 / 1290 = 3.73x | 3 / 12 = 4.00x | 6 / 12 = 2.00x |
| geometric mean | 1.59x [1.43, 1.81] n=18 | 1.70x [1.51, 1.92] n=18 | 2.01x [1.63, 2.53] n=18 | 1.61x [1.28, 2.03] n=18 | 1.59x [1.34, 1.93] n=18 |

NOT MET

- pooled cost saved is -64%, below 20%
