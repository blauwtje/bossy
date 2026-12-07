Start: bare claude-sonnet-5-5 medium, bossy claude-opus-5-5 skill. bossy lead: claude-sonnet-5-5. 18 cases, 3 runs per arm, 2026-12-07, claude 2.1.337

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes bossy | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| add-discount-feature | 36% more | n/a | 19% more | 24% more | 1 of 3 | 3 of 3 | 0 |
| add-email-validation | 5% more | n/a | 9% saved | 4% more | 3 of 3 | 3 of 3 | 0 |
| add-json-flag | 37% more | n/a | 5% more | 16% more | 2 of 3 | 3 of 3 | 0 |
| build-dependent-tests | 59% more | n/a | 70% more | 41% more | 0 of 3 | 3 of 3 | 0 |
| change-config-default | 27% more | n/a | 17% more | 30% more | 2 of 3 | 3 of 3 | 0 |
| extract-helper | 53% more | n/a | 37% more | 30% more | 0 of 3 | 3 of 3 | 0 |
| find-and-answer | 41% more | n/a | 100% more | 38% more | 3 of 3 | 3 of 3 | 420 |
| fix-pagination-bug | 95% more | n/a | 250% more | 188% more | 3 of 3 | 3 of 3 | 551 |
| fix-sort-diagnosis | 150% more | n/a | 356% more | 233% more | 3 of 3 | 3 of 3 | 624 |
| large-find-callers | 15% more | n/a | 13% more | 23% more | 3 of 3 | 3 of 3 | 0 |
| large-rename-option | 25% more | n/a | 14% more | 29% more | 3 of 3 | 3 of 3 | 0 |
| small-dead-export | 15% more | n/a | 3% saved | 20% more | 3 of 3 | 3 of 3 | 0 |
| small-default-param | 55% more | n/a | 29% more | 33% more | 0 of 3 | 3 of 3 | 0 |
| small-docs-update | 26% more | n/a | 6% saved | 26% more | 3 of 3 | 3 of 3 | 0 |
| small-importer-skip | 29% more | n/a | 11% more | 22% more | 3 of 3 | 3 of 3 | 0 |
| small-quote-style | 83% more | n/a | 75% more | 44% more | 0 of 3 | 3 of 3 | 0 |
| small-rename | 85% more | n/a | 58% more | 54% more | 0 of 3 | 3 of 3 | 0 |
| small-typo-message | 56% more | n/a | 44% more | 42% more | 0 of 3 | 3 of 3 | 0 |
| pooled | 47% more | n/a | 53% more | 48% more | 32 of 54 | 54 of 54 | 624 |

Cost per passing run: bossy 13% less than bare

Failed runs: Of the 42 runs whose case checks for a passing test run after the edit (14 cases), bare Sonnet showed one in 23 and bossy in all 42. Bare Sonnet 5.5 medium failed 22 of 54: in 19 the only failed check was that passing test run, and in 3 (build-dependent-tests) the only failed check was the commit. bossy failed none.

Median of runs per case, bare / bossy = bossy-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)

| Case | Cost | Total tokens | Output tokens | Turns | Time |
| --- | --- | --- | --- | --- | --- |
| add-discount-feature | 0.0668 / 0.0858 = 1.28x | 74900 / 111000 = 1.49x | 1470 / 1520 = 1.03x | 9 / 5 = 0.56x | 12 / 15 = 1.25x |
| add-email-validation | 0.0832 / 0.0791 = 0.95x | 118000 / 108000 = 0.91x | 2130 / 1320 = 0.62x | 13 / 5 = 0.38x | 16 / 13 = 0.81x |
| add-json-flag | 0.079 / 0.0894 = 1.13x | 100000 / 134000 = 1.34x | 1740 / 1520 = 0.87x | 14 / 11 = 0.79x | 14 / 14 = 1.00x |
| build-dependent-tests | 0.0633 / 0.0892 = 1.41x | 110000 / 172000 = 1.56x | 955 / 1400 = 1.47x | 9 / 11 = 1.22x | 11 / 19 = 1.73x |
| change-config-default | 0.0739 / 0.0969 = 1.31x | 96400 / 115000 = 1.19x | 1640 / 2170 = 1.32x | 11 / 16 = 1.45x | 14 / 16 = 1.14x |
| extract-helper | 0.0673 / 0.0873 = 1.30x | 77100 / 135000 = 1.74x | 1220 / 1440 = 1.18x | 10 / 11 = 1.10x | 10 / 14 = 1.40x |
| find-and-answer | 0.052 / 0.0677 = 1.30x | 71800 / 83700 = 1.17x | 537 / 871 = 1.62x | 4 / 5 = 1.25x | 7 / 9 = 1.29x |
| fix-pagination-bug | 0.0587 / 0.176 = 3.00x | 74700 / 156000 = 2.08x | 766 / 2880 = 3.77x | 7 / 4 = 0.57x | 8 / 31 = 3.88x |
| fix-sort-diagnosis | 0.0582 / 0.208 = 3.57x | 73600 / 187000 = 2.55x | 824 / 4390 = 5.32x | 6 / 4 = 0.67x | 9 / 43 = 4.78x |
| large-find-callers | 0.0529 / 0.0657 = 1.24x | 54800 / 62800 = 1.15x | 726 / 887 = 1.22x | 3 / 3 = 1.00x | 8 / 9 = 1.13x |
| large-rename-option | 0.0589 / 0.0752 = 1.28x | 76400 / 88900 = 1.16x | 587 / 843 = 1.44x | 4 / 5 = 1.25x | 9 / 11 = 1.22x |
| small-dead-export | 0.0614 / 0.0738 = 1.20x | 93200 / 107000 = 1.14x | 795 / 862 = 1.08x | 8 / 8 = 1.00x | 10 / 9 = 0.90x |
| small-default-param | 0.0488 / 0.0635 = 1.30x | 53800 / 83100 = 1.55x | 415 / 498 = 1.20x | 4 / 5 = 1.25x | 6 / 7 = 1.17x |
| small-docs-update | 0.0538 / 0.0792 = 1.47x | 54900 / 86900 = 1.58x | 649 / 1500 = 2.32x | 3 / 9 = 3.00x | 11 / 12 = 1.09x |
| small-importer-skip | 0.0638 / 0.0821 = 1.29x | 92600 / 130000 = 1.40x | 1100 / 1350 = 1.23x | 7 / 9 = 1.29x | 11 / 13 = 1.18x |
| small-quote-style | 0.0477 / 0.0694 = 1.45x | 53700 / 105000 = 1.95x | 365 / 717 = 1.96x | 3 / 6 = 2.00x | 5 / 9 = 1.80x |
| small-rename | 0.0486 / 0.0736 = 1.51x | 53800 / 106000 = 1.97x | 369 / 1130 = 3.05x | 3 / 9 = 3.00x | 7 / 10 = 1.43x |
| small-typo-message | 0.0478 / 0.0686 = 1.43x | 53700 / 83800 = 1.56x | 374 / 876 = 2.34x | 3 / 7 = 2.33x | 6 / 9 = 1.50x |
| geometric mean | 1.44x [1.27, 1.68] n=18 | 1.48x [1.32, 1.66] n=18 | 1.58x [1.25, 2.03] n=18 | 1.15x [0.90, 1.48] n=18 | 1.41x [1.17, 1.77] n=18 |

NOT MET

- pooled cost saved is -48%, below 20%

How this table was made: bossy is run C2, the same runs as the headline of [RESULTS.md](RESULTS.md). The bare arm is a fresh bare Sonnet 5.5 medium run of 2026-12-07 (`evals-cost/data/20261207T141030Z-claude-sonnet-5-5-medium.json`, `--jobs 4`): `claude plugin eval` on a copy of `evals-cost` with no plugin and `--ablation none`, which runs only the bare cases.

## History: bare Sonnet against the earlier bossy runs, effort high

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
