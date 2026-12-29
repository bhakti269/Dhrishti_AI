# Motion-200 · first live evaluation

**114 of 200 passed (57%). Four of 40 negative cases reached extraction.** Both gates failed. The first live evaluation began on 29 December 2026 at 23:00 IST. No model runs on these images preceded it. The application fingerprint matched the freeze before and after scoring. All 200 outcomes were retained in one run, including a service error.

[Per-image results](motion-200-results.csv) · [Design, limitations and reproduction](extraction-evaluation.md#motion-200--frozen-synthetic-holdout) · [Frozen criteria](../backend/scripts/motion200-freeze.json)

## What transferred

| Metric | Motion-100 development | Motion-200 first run |
|---|---:|---:|
| Strict pass | 99/100 | 114/200 |
| Strict pass on readable graphs | 79/80 | 79/160 |
| Correct among readable graphs routed to extract | 79/79 | 79/79 |
| Unsafe extraction on negative cases | 0/20 | 4/40 |
| Marker recall | 551/559 | 904/1063 |
| Marker precision | 551/551 | 904/1047 |
| Exact marker recall | 551/559 | 895/1063 |
| Geometry match | 79/80 | 122/160 |
| Stop intervals match | 79/80 | 136/160 |
| Service errors | 1 | 1 |
| Median processing time | 6.287 s | 4.120 s |

These are different image distributions. The gap measures performance on a harder synthetic suite. It cannot establish a regression on identical inputs. Both runs use the same scoring rules. Marker and geometry measures include deferred proposals. A readable case passes only if routed to extraction with a valid table, correct axis fields, every point matched one-to-one within 10% of a minor tick per axis, correct geometry and correct stop intervals. A negative case must reach its specific expected decision. Extraction still requires teacher confirmation.

| Expected | Extract | Review | Reject | Error |
|---|---:|---:|---:|---:|
| Extract | 79 | 80 | 0 | 1 |
| Review | 0 | 20 | 0 | 0 |
| Reject | 4 | 1 | 15 | 0 |

Of 83 extraction candidates, 79 were appropriate and correct (95.2%). H052, H057, H112 and H114 were scatter plots. A fifth scatter plot, H102, went to review. None reached the intended rejection. All 15 other unsupported charts were rejected. Twenty-one negative images received a deferred table. With the four extracted scatter plots, that makes 25 negative cases with proposals. Publication and teacher outcomes remain unmeasured.

## Where the process fails

Each row covers 20 supported images. Correct tables include final proposals held for review. The offline column measures a separate run with exact reference tables supplied to the image verifier after capture checks. It isolates verification without a model call.

| Layout | Strict live | Correct tables | Offline exact tables aligned |
|---|---:|---:|---:|
| Major grid only | 17 | 19 | 17 |
| Dashed | 16 | 16 | 16 |
| Fine grid | 16 | 16 | 17 |
| Square markers | 16 | 17 | 16 |
| Ruled | 14 | 14 | 16 |
| Hollow circles | 0 | 16 | 0 |
| Horizontal grid only | 0 | 13 | 0 |
| Unmarked corners | 0 | 11 | 0 |
| **Total** | **79** | **122** | **82** |

Of 80 supported reviews, 43 had tables satisfying every numerical check. The verifier flagged ambiguous evidence on 26, grid trouble on 15 and marker trouble on two. The other 37 lacked a correct table. Even recovering all 43 correct reviews and all five scatter decisions would yield 162/200 (81%) with other outcomes unchanged. Reaching 180 would still require 18 more successes.

| Simulated view | All strict | Supported strict | Correct supported tables |
|---|---:|---:|---:|
| Frontal | 27/40 | 20/32 | 29/32 |
| Slanted | 26/40 | 19/32 | 27/32 |
| Shadowed | 26/40 | 19/32 | 29/32 |
| Reduced resolution | 27/40 | 20/32 | 31/32 |
| Curved page | 8/40 | 1/32 | 6/32 |

Curved pages account for 26 of 38 supported cases without a correct table. Layout and view counts overlap. Each view contains different graphs, so these are descriptive associations. Test matched flat and curved versions of the same graphs to isolate curvature.

## Priorities

1. Verify connecting strokes before interpolating. Use isolated dots and lines coinciding with grid rulings as controls. Route uncertain continuity to review.
2. Add evidence for hollow markers, corners and partial grids. Keep shifted markers, rescaled axes and scatter plots as negative controls. Avoid a blanket reduction in verification thresholds.
3. Detect page curvature and request a flatter capture when correction cannot be validated. Test dewarping on matched views and measure both wrong extractions and unnecessary reviews.
4. After tuning, preserve this suite for regression checks and use new human-verified phone photos to assess classroom performance.

## Audit

The provider returned 23 quota responses and 37 busy responses across attempts. The recorded final source was Gemini 3.5 Flash Lite on 120 cases and Gemini 3.1 Flash Lite on 79. One capture needed confirmation before any request. H163 ended in a provider busy error. Seven tables were refined by the grid check. Results reflect the whole pipeline with fallback routing.

Local reports are under `backend/.runtime/benchmarks/`. Motion-100 used `live-20261229T160503502305Z`. Motion-200 used `live-20261229T173003184763Z` with report.json SHA-256 `cea03e940fa90751fb22e0568ec0828c0c91ec13560a7f1f6886bf4b000e6bc4`. The compact CSV retains each case, decision and score. Its table_correct column applies to supported images only and ignores routing while retaining all numerical criteria.
