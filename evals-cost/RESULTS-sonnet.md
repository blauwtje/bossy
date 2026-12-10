Start: bare claude-sonnet-5-5 medium, bossy claude-sonnet-5-5 skill. bossy lead: claude-sonnet-5-5. 18 cases, 3 runs per arm, 2026-12-10, claude 2.1.341

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes bossy | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| add-discount-feature | 1% saved | n/a | 2% saved | 5% more | 3 of 3 | 3 of 3 | 0 |
| add-email-validation | 2% saved | n/a | 0% saved | 44% more | 3 of 3 | 3 of 3 | 0 |
| add-json-flag | 11% more | n/a | 2% more | 33% more | 3 of 3 | 2 of 3 | 0 |
| build-dependent-tests | 44% more | n/a | 74% more | 34% more | 0 of 3 | 3 of 3 | 0 |
| change-config-default | 6% more | n/a | 11% more | 12% more | 3 of 3 | 3 of 3 | 0 |
| extract-helper | 41% more | n/a | 25% more | 14% more | 0 of 3 | 3 of 3 | 0 |
| find-and-answer | 47% more | n/a | 116% more | 30% more | 3 of 3 | 3 of 3 | 374 |
| fix-pagination-bug | 103% more | n/a | 277% more | 114% more | 3 of 3 | 3 of 3 | 398 |
| fix-sort-diagnosis | 153% more | n/a | 285% more | 126% more | 3 of 3 | 3 of 3 | 475 |
| large-find-callers | 174% more | n/a | 255% more | 59% more | 3 of 3 | 3 of 3 | 434 |
| large-rename-option | 49% more | n/a | 52% more | 27% more | 3 of 3 | 3 of 3 | 0 |
| small-dead-export | 40% more | n/a | 42% more | 31% more | 3 of 3 | 3 of 3 | 0 |
| small-default-param | 15% more | n/a | 62% more | 26% more | 0 of 3 | 3 of 3 | 0 |
| small-docs-update | 5% more | n/a | 0% saved | 15% more | 3 of 3 | 3 of 3 | 0 |
| small-importer-skip | 24% more | n/a | 37% more | 28% more | 3 of 3 | 3 of 3 | 0 |
| small-quote-style | 83% more | n/a | 100% more | 46% more | 0 of 3 | 2 of 3 | 0 |
| small-rename | 56% more | n/a | 100% more | 44% more | 0 of 3 | 3 of 3 | 0 |
| small-typo-message | 69% more | n/a | 79% more | 45% more | 0 of 3 | 3 of 3 | 0 |
| pooled | 44% more | n/a | 67% more | 38% more | 36 of 54 | 52 of 54 | 475 |

Cost per passing run: bossy 5% less than bare

Failed runs: Of the 42 runs whose case checks for a passing test run after the edit (14 cases), bare Sonnet showed one in 27 and bossy in 41. Bare Sonnet 5.5 medium failed 18 of 54: in 15 the only failed check was that passing test run (extract-helper, small-default-param, small-quote-style, small-rename and small-typo-message, 3 each), and in 3 (build-dependent-tests) the only failed check was the commit. bossy failed 2 of 54: in 1 no passing test run was seen (add-json-flag), and in 1 the code was wrong (small-quote-style left double quotes).

Median of runs per case, bare / bossy = bossy-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)

| Case | Cost | Total tokens | Output tokens | Turns | Time |
| --- | --- | --- | --- | --- | --- |
| add-discount-feature | 0.11 / 0.12 = 1.09x | 100000 / 113000 = 1.13x | 1820 / 1570 = 0.86x | 10 / 5 = 0.50x | 14 / 14 = 1.00x |
| add-email-validation | 0.0838 / 0.116 = 1.39x | 121000 / 112000 = 0.92x | 2000 / 1390 = 0.70x | 13 / 5 = 0.38x | 16 / 15 = 0.94x |
| add-json-flag | 0.0824 / 0.113 = 1.38x | 103000 / 112000 = 1.09x | 1790 / 1500 = 0.84x | 15 / 10 = 0.67x | 13 / 14 = 1.08x |
| build-dependent-tests | 0.0646 / 0.0858 = 1.33x | 95800 / 133000 = 1.39x | 959 / 1390 = 1.45x | 9 / 7 = 0.78x | 10 / 18 = 1.80x |
| change-config-default | 0.082 / 0.0873 = 1.07x | 100000 / 92200 = 0.92x | 1990 / 1780 = 0.90x | 15 / 10 = 0.67x | 12 / 13 = 1.08x |
| extract-helper | 0.07 / 0.0817 = 1.17x | 79300 / 113000 = 1.42x | 1260 / 1250 = 0.99x | 10 / 8 = 0.80x | 9 / 11 = 1.22x |
| find-and-answer | 0.0601 / 0.0712 = 1.18x | 77300 / 86500 = 1.12x | 729 / 960 = 1.32x | 6 / 5 = 0.83x | 6 / 9 = 1.50x |
| fix-pagination-bug | 0.0589 / 0.128 = 2.18x | 76900 / 172000 = 2.24x | 590 / 2610 = 4.43x | 5 / 5 = 1.00x | 7 / 28 = 4.00x |
| fix-sort-diagnosis | 0.0614 / 0.136 = 2.21x | 77200 / 199000 = 2.57x | 820 / 3630 = 4.42x | 5 / 5 = 1.00x | 9 / 33 = 3.67x |
| large-find-callers | 0.0559 / 0.095 = 1.70x | 57000 / 194000 = 3.40x | 735 / 4590 = 6.25x | 3 / 5 = 1.67x | 6 / 30 = 5.00x |
| large-rename-option | 0.0644 / 0.0818 = 1.27x | 80100 / 114000 = 1.42x | 742 / 1080 = 1.46x | 5 / 6 = 1.20x | 7 / 12 = 1.71x |
| small-dead-export | 0.0643 / 0.0842 = 1.31x | 96600 / 135000 = 1.40x | 852 / 1160 = 1.36x | 8 / 10 = 1.25x | 8 / 11 = 1.38x |
| small-default-param | 0.0519 / 0.0653 = 1.26x | 56200 / 64500 = 1.15x | 428 / 639 = 1.49x | 4 / 5 = 1.25x | 4 / 7 = 1.75x |
| small-docs-update | 0.074 / 0.0829 = 1.12x | 98900 / 89900 = 0.91x | 1530 / 1620 = 1.06x | 10 / 9 = 0.90x | 13 / 12 = 0.92x |
| small-importer-skip | 0.0683 / 0.0877 = 1.28x | 115000 / 135000 = 1.17x | 1070 / 1520 = 1.42x | 8 / 10 = 1.25x | 10 / 14 = 1.40x |
| small-quote-style | 0.0502 / 0.0725 = 1.45x | 55700 / 108000 = 1.94x | 381 / 856 = 2.25x | 3 / 6 = 2.00x | 4 / 9 = 2.25x |
| small-rename | 0.0503 / 0.0704 = 1.40x | 55900 / 86500 = 1.55x | 336 / 862 = 2.57x | 3 / 6 = 2.00x | 4 / 8 = 2.00x |
| small-typo-message | 0.0495 / 0.0728 = 1.47x | 55500 / 87100 = 1.57x | 362 / 921 = 2.54x | 3 / 7 = 2.33x | 4 / 8 = 2.00x |
| geometric mean | 1.37x [1.26, 1.51] n=18 | 1.42x [1.21, 1.68] n=18 | 1.63x [1.24, 2.20] n=18 | 1.02x [0.82, 1.27] n=18 | 1.69x [1.36, 2.14] n=18 |

NOT MET

- add-json-flag: bossy passes 2 of 3 against 3 of 3 bare

- pooled cost saved is -38%, below 20%

How this table was made: bossy is the same `--arm bossy --skill-effort` run as the headline of [RESULTS.md](RESULTS.md) (`evals-cost/data/20261210T095623Z-claude-sonnet-5-5-skill.json`, session started on Sonnet 5.5, lead Sonnet 5.5). The bare arm is the bare half of a `--arm bare-passive` run on Sonnet 5.5 medium (`evals-cost/data/20261210T095405Z-claude-sonnet-5-5-medium.json`). Both ran at `--jobs 8` on 2026-12-10 with Claude Code 2.1.341. The cost interval [1.26, 1.51] lies above 1.0x: on Sonnet, bossy costs more. Pass counts differ on 7 of 18 cases (6 for bossy, 1 for bare), and the sign test does not reach p < 0.05, so that is not a pass-rate claim.

## Passive arm

Both arms come from one `--arm bare-passive` run on Sonnet 5.5 medium (`evals-cost/data/20261210T095405Z-claude-sonnet-5-5-medium.json`, `--jobs 8`, 2026-12-10).

Start: claude-sonnet-5-5 medium in both arms. 18 cases, 3 runs per arm, 2026-12-10, claude 2.1.341

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes passive | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| add-discount-feature | 14% more | n/a | 2% more | 1% saved | 3 of 3 | 3 of 3 | 0 |
| add-email-validation | 5% saved | n/a | 11% saved | 23% more | 3 of 3 | 3 of 3 | 0 |
| add-json-flag | 2% more | n/a | 3% saved | 1% more | 3 of 3 | 3 of 3 | 0 |
| build-dependent-tests | 51% more | n/a | 116% more | 41% more | 0 of 3 | 0 of 3 | 0 |
| change-config-default | 30% saved | n/a | 22% saved | 21% saved | 3 of 3 | 3 of 3 | 0 |
| extract-helper | 115% more | n/a | 64% more | 28% more | 0 of 3 | 3 of 3 | 0 |
| find-and-answer | 4% more | n/a | 21% more | 10% more | 3 of 3 | 3 of 3 | 0 |
| fix-pagination-bug | 5% saved | n/a | 0% saved | 2% more | 3 of 3 | 3 of 3 | 0 |
| fix-sort-diagnosis | 3% more | n/a | 0% saved | 6% more | 3 of 3 | 3 of 3 | 0 |
| large-find-callers | 8% more | n/a | 5% more | 11% more | 3 of 3 | 3 of 3 | 0 |
| large-rename-option | 27% more | n/a | 30% more | 22% more | 3 of 3 | 3 of 3 | 0 |
| small-dead-export | 5% saved | n/a | 4% saved | 1% more | 3 of 3 | 3 of 3 | 0 |
| small-default-param | 74% more | n/a | 62% more | 18% more | 0 of 3 | 3 of 3 | 0 |
| small-docs-update | 2% more | n/a | 8% saved | 4% saved | 3 of 3 | 3 of 3 | 0 |
| small-importer-skip | 15% saved | n/a | 10% saved | 0% saved | 3 of 3 | 3 of 3 | 0 |
| small-quote-style | 147% more | n/a | 107% more | 37% more | 0 of 3 | 3 of 3 | 0 |
| small-rename | 87% more | n/a | 85% more | 24% more | 0 of 3 | 3 of 3 | 0 |
| small-typo-message | 88% more | n/a | 86% more | 26% more | 0 of 3 | 3 of 3 | 0 |
| pooled | 24% more | n/a | 19% more | 11% more | 36 of 54 | 51 of 54 | 0 |

Cost per passing run: passive 22% less than bare

Failed runs: Of the 42 runs whose case checks for a passing test run after the edit, bare Sonnet showed one in 27 and passive in 42. passive failed 3 of 54, all build-dependent-tests: 2 on `dependent-fixed` and 1 on the commit.

Median of runs per case, bare / passive = passive-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)

| Case | Cost | Total tokens | Output tokens | Turns | Time |
| --- | --- | --- | --- | --- | --- |
| add-discount-feature | 0.11 / 0.108 = 0.98x | 100000 / 102000 = 1.02x | 1820 / 1400 = 0.77x | 10 / 5 = 0.50x | 14 / 14 = 1.00x |
| add-email-validation | 0.0838 / 0.102 = 1.22x | 121000 / 99800 = 0.82x | 2000 / 1310 = 0.66x | 13 / 5 = 0.38x | 16 / 12 = 0.75x |
| add-json-flag | 0.0824 / 0.0841 = 1.02x | 103000 / 105000 = 1.02x | 1790 / 1750 = 0.98x | 15 / 15 = 1.00x | 13 / 13 = 1.00x |
| build-dependent-tests | 0.0646 / 0.0941 = 1.46x | 95800 / 134000 = 1.40x | 959 / 1770 = 1.85x | 9 / 7 = 0.78x | 10 / 24 = 2.40x |
| change-config-default | 0.082 / 0.0625 = 0.76x | 100000 / 59500 = 0.59x | 1990 / 937 = 0.47x | 15 / 3 = 0.20x | 12 / 9 = 0.75x |
| extract-helper | 0.07 / 0.0924 = 1.32x | 79300 / 172000 = 2.16x | 1260 / 1860 = 1.48x | 10 / 14 = 1.40x | 9 / 16 = 1.78x |
| find-and-answer | 0.0601 / 0.0645 = 1.07x | 77300 / 79800 = 1.03x | 729 / 846 = 1.16x | 6 / 7 = 1.17x | 6 / 8 = 1.33x |
| fix-pagination-bug | 0.0589 / 0.0614 = 1.04x | 76900 / 78800 = 1.03x | 590 / 636 = 1.08x | 5 / 5 = 1.00x | 7 / 7 = 1.00x |
| fix-sort-diagnosis | 0.0614 / 0.0634 = 1.03x | 77200 / 78900 = 1.02x | 820 / 848 = 1.03x | 5 / 6 = 1.20x | 9 / 8 = 0.89x |
| large-find-callers | 0.0559 / 0.0617 = 1.10x | 57000 / 61400 = 1.08x | 735 / 698 = 0.95x | 3 / 3 = 1.00x | 6 / 7 = 1.17x |
| large-rename-option | 0.0644 / 0.0787 = 1.22x | 80100 / 108000 = 1.35x | 742 / 1010 = 1.37x | 5 / 5 = 1.00x | 7 / 10 = 1.43x |
| small-dead-export | 0.0643 / 0.0664 = 1.03x | 96600 / 99100 = 1.03x | 852 / 822 = 0.96x | 8 / 8 = 1.00x | 8 / 8 = 1.00x |
| small-default-param | 0.0519 / 0.0615 = 1.19x | 56200 / 97700 = 1.74x | 428 / 563 = 1.32x | 4 / 6 = 1.50x | 4 / 7 = 1.75x |
| small-docs-update | 0.074 / 0.0692 = 0.94x | 98900 / 101000 = 1.02x | 1530 / 763 = 0.50x | 10 / 5 = 0.50x | 13 / 10 = 0.77x |
| small-importer-skip | 0.0683 / 0.0652 = 0.95x | 115000 / 78500 = 0.68x | 1070 / 982 = 0.92x | 8 / 7 = 0.88x | 10 / 8 = 0.80x |
| small-quote-style | 0.0502 / 0.069 = 1.38x | 55700 / 138000 = 2.47x | 381 / 778 = 2.04x | 3 / 7 = 2.33x | 4 / 10 = 2.50x |
| small-rename | 0.0503 / 0.0612 = 1.22x | 55900 / 97800 = 1.75x | 336 / 506 = 1.51x | 3 / 5 = 1.67x | 4 / 8 = 2.00x |
| small-typo-message | 0.0495 / 0.0616 = 1.24x | 55500 / 97800 = 1.76x | 362 / 530 = 1.46x | 3 / 5 = 1.67x | 4 / 8 = 2.00x |
| geometric mean | 1.11x [1.03, 1.19] n=18 | 1.19x [1.00, 1.41] n=18 | 1.06x [0.88, 1.27] n=18 | 0.93x [0.70, 1.19] n=18 | 1.24x [1.04, 1.50] n=18 |

MET

The verdict is MET because passive costs no bare pass and the 20% saving rule applies to the bossy arm only. Pooled cost is 11% more and the cost interval [1.03, 1.19] lies above 1.0x, so passive is not cheaper per run; per passing run it costs 22% less because it passed 51 of 54 runs against 36 of 54. Pass counts differ on 5 of 18 cases, all for passive: too few to call a difference.

## Previous headline: run C2 against bare Sonnet 5.5 medium, 2026-12-07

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
