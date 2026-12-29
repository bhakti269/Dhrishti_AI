# Graph extraction reliability and evaluation

The supported MVP is a **single continuous piecewise-linear graph with numeric linear axes** and strictly increasing x. It is not a general chart reader. Gemini provides a proposed decision and, when supported and readable, a table. Plain code checks the result. A teacher must compare and confirm a graph before publication. Model classification can still be wrong; it is not a mathematical proof of the image's topology.

## Production flow

```mermaid
flowchart TD
    A[Teacher uploads photo] --> B[Validate and preprocess image]
    B --> P{Reliable plot frame?}
    P -->|Yes| R[Correct perspective and recheck grid]
    P -->|No| C[Gemini structured decision]
    R -->|Grid confirmed| C
    R -->|Uncertain| S[Keep deskewed crop]
    S --> C
    C --> D{Decision}
    D -->|Supported and readable| E[Normalize and validate proposed table]
    D -->|Uncertain| F[Manual review required]
    D -->|Unsupported| G[Reject; upload a supported graph]
    D -->|Technical failure| H[Retry or try fallback within request budget]
    H -->|Exhausted| I[Extraction failed]
    F --> J[Clearer reading retry or verified manual entry]
    I --> J
    E --> T{Reliable centres near grid intersections?}
    T -->|Yes| U[Reconstruct nearby estimates and recheck]
    T -->|No| N{Grid and markers agree?}
    U --> N
    N -->|Yes| K[Teacher review]
    N -->|Mismatch or insufficient evidence| O[Compare and save draft manually]
    O --> K
    J --> K
    K --> L{Valid table and explicit teacher confirmation?}
    L -->|No| K
    L -->|Yes| M[Lock and publish student lesson]
```

- **NEEDS_REVIEW:** a proposed table; even valid tables cannot be published automatically.
- **REVIEW_REQUIRED** can mean an uncertain model result without a table, or a proposed table that failed the independent checks. Retry or enter a supported graph manually when there is no table. When a draft exists, compare it with the photo and save before confirming. Saving a draft allows human review even if the detector remains uncertain. Arithmetic errors still block publication.
- **UNSUPPORTED:** curve, multiple lines, unsupported axes, or non-line graph. The table is discarded even when a contradictory candidate is supplied. Save, retry, and lock are blocked; upload a new supported graph.
- **EXTRACTION_FAILED:** transport, provider, timeout, malformed structured response, or unexpected error. Retry remains available. Invalid JSON gets one retry per model; quota/busy/timeout can switch to the fallback. No unrestricted retries, and raw provider error messages are not shown.
- Numerical safeguards: finite values, at most 100 points, no more than 200 axis intervals, absolute axis limits of 10^12, tick step of at least 10^-6, increasing x, in-range readings, valid labels and units. Frontend tick loops are bounded as defense in depth.

## Perspective correction before extraction

The capture check runs on the upright crop before enhancement. A retake still blocks extraction. A warning still requires an explicit teacher decision. After deskewing and contrast adjustment, the preprocessor skips photos that already have a reliable rectangular grid. For a tilted plot, it searches for one large, closed, convex frame, fits each edge away from its endpoints, and intersects adjacent fitted lines to recover the four corners. A projective transform maps these to a rectangle while fitting the full cropped page, including printed labels, inside the output canvas.

Correction is accepted only when the resulting horizontal and vertical grid lines have regular spacing, the left and bottom axes are visible, and the recovered grid agrees with the projected frame within six pixels. An ambiguous frame, excessive distortion, or missing grid leaves the deskewed crop unchanged. The detector can retry at different contrast thresholds and discard isolated outer strokes such as page rules. Every retained interval must still fit one regular grid. The detector can separate narrow rulings from wider labels. For a mild page bend it fits cubic curves to the top and bottom edges while discarding outliers such as markers. The two estimated bends must agree within three pixels. Severe or inconsistent bends are not treated as a common displacement. The algorithm resamples along each column and requires a regular grid before accepting the result. This cannot flatten arbitrary spine folds.

If no reliable grid correction or rectangular grid is available, the general page method can still correct converging lines if the sharpening gain passes its threshold. It runs on the deskewed photo, never on top of a successful plot correction. Both paths preserve a private comparison crop. Capture warnings and teacher review still apply.

The model, independent checks, retry, save, lock and overlay all use the same corrected PNG. Only when correction succeeds, a second PNG stores the cropped, deskewed image before the projective transform. Teachers can compare it using **Compare before**. Projected markers and manual corner controls are hidden in this view because those coordinates belong to the corrected photo. Both versions are behind the same teacher authorization. Old drafts retain their original image. No photo is included in a student lesson.

## Provider recovery

The extractor uses the primary, fallback and recovery models in order, removing duplicates. The default recovery model is gemini-3.1-flash-lite. Set GEMINI_RECOVERY_MODEL to an empty value to disable it. A 429 or 404 skips that model for the next 60 seconds on that reader. Two server failures move a model behind healthy alternatives for 90 seconds, while a successful response restores it. Routing state is local to the reader and resets at process restart. Each photo is limited to four requests total. The first 500, 502, 503 or 504 on a model queues that model for one delayed retry after trying the alternative. Delays start at one second and double, with up to half a second of random jitter. A malformed response can use the same retry allowance. No model gets more than two calls per image. Delayed retries may start only within the first 40 seconds. Each individual call has a 40-second timeout, so the full operation can take longer.

Network and credential failures stop immediately. A timeout can try the alternative. Explicit review and unsupported classifications are final. The per-image attempts log records model, result and HTTP status when available. A cooldown entry represents a skipped call. A non-error response after a busy attempt can still fail the scoring criteria.

## Independent coordinate checks

The verifier reads the same cleaned PNG the teacher sees. It detects regular horizontal and vertical rulings, checks the left and bottom axes, and looks for dark filled disks thicker than the plotted line. Geometry is measured without model values or benchmark answers. A compatible number of grid intervals must fit the proposed linear tick spacing. Each projected row needs a distinct marker within 10% of a detected grid interval on each axis, with a 3-pixel minimum tolerance only at measured grid lines. Fractional values are interpolated between neighbouring rulings and use the tighter 10% threshold on dense plots.

- **Aligned** means marker positions agree conditional on the proposed axis ranges. A consistently rescaled table can still align. Check the printed numbers, units, graph type and connecting segments manually.
- **Suspicious** means unmatched readings or additional markers. Row numbers follow the normalized left-to-right table. On save and lock the verifier only checks the submitted values.
- **Unverified** means invalid data, uncertain grid or scale, indistinct markers, or an unavailable image. Angled images, markerless lines, hollow dots and faint grids may require manual comparison.

The teacher record stores pixel bounds, grid counts and marker centres when available. Changes trigger a fresh check on save. Locking checks the saved evidence again and requires explicit confirmation. Student lessons omit these details.

### Refining a machine draft

The checker uses a local paper estimate to separate marker centres from faint rulings under uneven light. It requires visible ink near at least 60% of the expected non-origin numbered ticks on each axis. A separate offline digit reader segments small tick-label patches and matches their shapes against locally rendered digit templates. It handles non-negative decimal values on regular linear scales. Fonts available on the host affect coverage. At least three legible numbers spanning half an axis must support one consistent progression before the reader can flag a conflicting origin or step. The OCR never supplies missing numbers. Inconclusive OCR leaves the geometry and label-presence checks in force. It cannot establish units or guarantee the proposed scale is correct.

Only the first machine reading and a requested re-extraction can be refined. The candidate must be valid, with as many distinct, ordered centres as readings. Both coordinates of every centre must be within the smaller of four pixels and 20% of the grid pitch from an intersection. The code converts each integer grid index to axis units using the model's bounds, reversing the vertical pixel direction. It abandons the entire refinement if one change reaches 95% of a subdivision. The candidate must pass a new validation and image check. Otherwise the initial outcome stands.

Changes appear in teacher warnings with original and proposed values. Benchmark JSON preserves the original normalized table for refined drafts. A teacher must check labels, scale, units and the connecting line. Never use this method to fill missing points or infer unreadable scales.

### Comparing readings on the photo

On the teacher review page, numbered rings project the editable table onto the cleaned photo. Diamonds show detected marker centres. A red exclamation mark identifies an unmatched saved reading. An extra diamond may indicate an omitted point. Check the original ink with **Hide markers** and use up to 400% zoom for nearby points. Select a ring to focus its row, or select a row number to return to the photo. Editing a value moves its ring immediately. Saving reruns the independent checks. Incomplete or out-of-range values are listed below the photo instead of being pinned to the nearest edge.

When the grid is uncertain, compare side by side or choose **Set plot corners**. Check the axis minimum and maximum values first. Mark the corners of that range in this order.

1. Bottom left (minimum x, minimum y)
2. Bottom right (maximum x, minimum y)
3. Top right (maximum x, maximum y)
4. Top left (minimum x, maximum y)

Click or tap each corner, or move the crosshair with arrow keys and press Enter. Shift moves ten pixels. Undo removes the most recent anchor. Escape cancels. The projection assumes a flat page with linear axes. Check interior ticks against the photo, particularly on bent pages. Reset corners to return to automatic or side-by-side review. Manual calibration is local to the open review and never changes verification evidence, edits readings or grants permission to publish.

### Cached prediction replay on 27 December 2026

From `backend`, run `.venv/bin/python scripts/replay_coordinates.py .runtime/benchmarks/live-20261226T143036147432Z/report.json` with the original local report. This isolates the verifier by keeping the original Gemini proposals and decisions without tables. It skips capture gating and makes no model requests.

| Motion-50 measurement | Original | Replay |
|---|---:|---:|
| Strict pass | 21/50 | 22/50 |
| Review/reject cases routed to extract | 5/20 | 0/20 |
| Review/reject cases with any proposed table | 5/20 | 5/20 |

The checker aligned 4 tables and deferred 26 as unverified. There were no localized mismatches in this replay. The remaining 20 inputs had no proposal. Five review cases were correctly deferred, while four correct supported extractions lost strict credit. Marker coordinates were unchanged. These simulated views informed detector tuning. Neither real-phone accuracy nor post-review publication errors were measured here.

## Run the benchmark

From the repository root:

```bash
cd backend
# Offline smoke test; 50 actual image preprocessing runs but NO AI reading:
.venv/bin/python scripts/benchmark_extraction.py --mode mock --views all

# Live reading of one diffuse view for each of 10 graphs:
.venv/bin/python scripts/benchmark_extraction.py --mode live --views diffuse

# Full robustness benchmark (50 views):
.venv/bin/python scripts/benchmark_extraction.py --mode live --views all
```

Live mode uses GEMINI_API_KEY from the environment or backend/.env and the configured primary/fallback Gemini models. It **never** silently substitutes mock results. Use `--limit 1` to check the configuration, `--delay 10` to space requests, and `--out /path/to/new-directory` to choose a report destination. The default delay is 5 seconds, and one image can use up to four model requests including retries. Check API quota and costs before the full run. A rate limit on one model permits continuing if another model had a temporary busy response or timeout. The script stops on exhausted quota, networking, credential or non-retryable provider errors. An interrupted or partial run is labeled with the actual completed denominator and reason. Do not present a partial run as a full benchmark.

After an interruption, repeat the same benchmark command with `--resume path/to/report.json`. The runner checks dataset and reference hashes, model order, mode, selected count, scoring tolerance and ordered image identities. It keeps every recorded outcome, including failures, and creates a new output directory. Only resume with the same extraction code. The checkpoint does not fingerprint implementation files.

Reports are written under `backend/.runtime/benchmarks/<mode>-<UTC timestamp>/`: `report.md` for the readable summary, `report.json` for full machine-readable scores, and `images.csv` for analysis. These runtime files are ignored by Git. The evaluation validates SHA-256 hashes before submitting image bytes and never includes reference answers or filenames in prompts. Reports identify mode, model(s), reference hashes, elapsed times and outcomes, not API keys.

## What the 50 views measure

Ten underlying graphs, each with five synthetic lighting/tilt/perspective/blur/noise views. Six graphs (30 views) have known single-line coordinates; G01 (5 views) requires review; G02, G03 and G07 (15 views) must be rejected. Reference: [dataset instructions](../backend/test-data/motion-50/README.txt). These are controlled simulated images, not 50 separate real phone photos. G05, G06 and G07 also share data. PlotQA is a separate existing dataset and is not scored by this Motion-50-specific runner.

| Metric | Definition |
|---|---|
| Decision accuracy | Correct extract/review/reject decision; technical failure is never a correct rejection |
| Unsafe acceptance | Reference review/reject routed to extract. The separate unsafe proposal count includes all returned drafts, even those routed to manual review. |
| Axis accuracy | Unit (normalized), minimum, maximum, labeled tick interval per axis; 8 checks per supported view |
| Marker precision/recall | Ordered one-to-one x/y matching, 10% of each reference minor tick tolerance; missing and extra points penalized |
| Exact marker recall | Same matching with absolute tolerance 10^-8 |
| Geometry | Linear interpolation agrees at the union of x breakpoints with endpoint coverage and y tolerance; independent from marker recovery |
| Stops | All maximal horizontal intervals match in count and endpoints within x tolerance |
| Strict pass | Correct action; for supported graphs also valid table, all axis fields, full marker precision/recall, geometry and stops |
| Latency | Preprocessing plus extraction plus production validation (excludes report scoring and inter-request delay) |

A missed supported extraction still contributes every expected point and axis field to the denominators. Invalid tables or wrong units earn no point credit. Supported reference minima are zero; other domains require their own reference schema. Metrics are reported by graph and view; avoid treating correlated views as independent evidence. This reference suite was used to guide the prompt, so it is a development benchmark, not a held-out generalization test.

## Real phone holdout

The existing `backend/my-photos` examples were generated by a script. Keep them and Motion-50 outside the real camera set. Use a new private folder under `backend/.runtime/` for each collection. The following commands run from `backend`.

1. Save original, previously unused photographs as simple filenames such as `P001.jpg` in `.runtime/phone-holdout/`. Use JPG, PNG or WebP with one graph per image. Remove personal details before collection. Include clear, angled and unevenly lit pages, as well as unsupported examples. Keep all views of one source together.
2. Run `.venv/bin/python scripts/phone_holdout.py init .runtime/phone-holdout`. This creates a blank `annotations.json` with file hashes. It refuses to overwrite existing annotations.
3. Before any model run, read the paper independently. Enter the fields below, have a second reader check ambiguous values, and freeze a copy of the annotations. Never infer reference points from the model output.
4. Run the local check. Only send images to Gemini if their use is permitted. The live command sends cleaned images to the configured provider. It keeps the annotations and filenames local.

| Field | Entry |
|---|---|
| graph | Stable anonymous source ID, shared across views of the same graph |
| lighting | Short condition code using letters, numbers, underscores or hyphens |
| real_unseen_photo | Set to true only for genuine camera images withheld from tuning |
| manually_verified | Set to true only after independent human verification |
| expected_action | `extract` for supported readable input, `review` for uncertain evidence, `reject` for unsupported input |
| x_axis and y_axis | For extract only, objects with `label`, `unit`, `min`, `max`, `tick_step` (labelled interval), and `minor_tick` (smallest interval) |
| points | For extract only, all [x, y] pairs in increasing x order, including markers along flat segments. Leave both axes and points null for review and reject. |

```bash
.venv/bin/python scripts/phone_holdout.py check .runtime/phone-holdout
.venv/bin/python scripts/benchmark_extraction.py --mode live --views all --phone-holdout .runtime/phone-holdout
```

The checker rejects changed files, duplicate inputs, exact copies of bundled fixtures, inconsistent references and incomplete annotations. It cannot prove camera origin or independence. Those require human attestation. Reports go under `.runtime/benchmarks/phone-live-*`. Report separate counts for views and source graphs. Once the results inform tuning, retire this set from held-out claims.

### Post-review measurement

After a teacher has compared and locked lessons in the app, run the offline audit against the directory actually used for those lessons.

```bash
.venv/bin/python scripts/audit_publications.py .runtime/phone-holdout .runtime/live
```

The audit opens SQLite read-only and matches saved PNGs to the independently prepared reference photographs by exact hash. Use the same full-frame upload, without an additional crop. Changed preprocessing or a different crop can prevent a match. Report the number of photos matched alongside the number of locked records assessed. A rejected graph that was published counts as incorrect. Review-only references have no numeric truth and stay unscored. With zero assessed records the incorrect count is null, never zero. The audit checks numeric content, units and supported type within the benchmark tolerance. It cannot verify that a teacher actually compared the image, judge wording or recover earlier unlocked versions.

## Actual offline baseline (26 December 2026)

Full 50-view mock run: **not Gemini accuracy**. The mock extractor deliberately returns the same Bus A table for every image. The measured baseline demonstrates the evaluation can tell structurally valid but wrong tables from successful readings.

| Metric | Measured mock |
|---|---:|
| Completed | 50/50 |
| Decision accuracy | 30/50 |
| Strict pass | 0/50 |
| Unsafe acceptance | 20/20 review/reject views |
| Axis fields | 140/240 |
| Marker recall | 20/150 |
| Marker precision | 20/150 |
| Geometry match | 0/30 |
| Stops match | 0/30 |

## Actual live run, one view per graph (26 December 2026, 20:46 UTC)

`--mode live --views diffuse`: the evenly lit view of each of the ten graphs, so **10 of the 50 views**. The run was set up with `gemini-3.8-flash` and `gemini-3.5-flash-lite` as the backup; the backup model gave the final answer for all ten images.

| Metric | Measured live |
|---|---:|
| Completed | 10/10 |
| Decision accuracy | 9/10 |
| Strict pass | 9/10 |
| Unsafe acceptance | 1/4 review/reject views |
| Axis fields | 48/48 |
| Marker recall | 30/30 |
| Marker precision | 30/30 |
| Exact marker recall | 30/30 |
| Geometry match | 6/6 |
| Stops match | 6/6 |
| Median time per image | 6.9 s |

**The one failure:** G01 should have been sent for manual review, but the model proposed a table. The app's own validation found the table invalid (a reading of 40.5 km on an axis that ends at 40), and an invalid table cannot be locked, so students would not have received it as it was. A wrong table that happened to be valid would be stopped only by the teacher's check.

**What this does and does not show:** the six supported graphs were read without error in good light. It says nothing about tilted, dim or blurred photos (see the next section), about the primary model, or about graphs outside this set, which was also used to guide the prompt.

## Full live evaluation completed 28 December 2026 IST

The [paired Motion-50 report](motion-50-live-comparison.md) compares the 26 December baseline with the complete fresh run. Both runs recorded the fallback model `gemini-3.5-flash-lite` on every row. Four current requests ended in provider errors and remain in the denominator. An earlier interrupted 39-view attempt is excluded in full.

**25 of 50 views passed strictly, up from 21.** Of those 25 passes, 14 were correct rejections, five were appropriate manual reviews and six were fully correct supported extractions. None of the 20 review/reject views was routed to extraction. Five still contained a proposed table. Teachers must verify any draft before publication.

| Internal engineering goal | Measured | Target |
|---|---:|---:|
| Strict pass | 50.0% | ≥85% |
| Marker recall | 56.0% | ≥90% |
| Marker precision | 62.7% | ≥90% |
| Geometry match | 33.3% | ≥85% |
| Stops match | 76.7% | ≥90% |
| Unsafe acceptances | 0/20 | 0/20 |
| Incorrect published lessons | Unmeasured | 0 observed |

### What needs work

- Capture classified all 50 simulated views as ready. All six supported diffuse views passed. Of the remaining 24 supported views, 20 lacked a reliable detected grid, one failed table validation, and three returned provider errors. The lighting variants also change camera angle, blur and other factors, so these data cannot isolate a lighting effect.
- Four of 21 deferred supported drafts met every numeric criterion. All four depict the same flat G10 graph. Loosening the gate across all images would expose 17 incorrect drafts to normal review.
- The 21 deferred supported tables have the same respective point counts as their references. Pairing points by left-to-right position for diagnosis only, 58 of 104 pairs were within tolerance on both axes, 37 missed only y, and nine missed both. This diagnostic ignores table validity. Official metrics use ordered matching and exclude invalid tables from credit.
- Prioritize perspective correction and vertical calibration on non-diffuse views. Recheck marker centres against the rectified grid and keep teacher confirmation. Measure whether the new approach improves the 6/30 supported pass rate without increasing unsafe acceptance.

The results apply to the simulated development set. The interactive overlay was outside this unattended benchmark. Real camera accuracy, teacher correction time and post-review publication errors remain unmeasured.

### Reproduce the paired report

From `backend`, use the two completed local report files. The comparison checks dataset hashes, complete view coverage, live mode and matching tolerances.

```bash
.venv/bin/python scripts/compare_extraction.py \
  .runtime/benchmarks/live-20261226T143036147432Z/report.json \
  .runtime/benchmarks/live-20261227T182740336089Z/report.json
```

## Perspective correction on Motion-50

[Paired live report by graph](motion-50-perspective-comparison.md) · 28 December 2026 IST · Gemini 3.5 Flash-Lite.

| Measure | Previous pipeline | With correction | Internal target |
|---|---:|---:|---:|
| Strict pass | 25/50 | 45/50 (90%) | ≥85% |
| Marker recall | 56% | 132/150 (88%) | ≥90% |
| Marker precision | 62.7% | 132/132 (100%) | ≥90% |
| Geometry match | 33.3% | 27/30 (90%) | ≥85% |
| Stops match | 76.7% | 27/30 (90%) | ≥90% |
| Unsafe acceptances | 0/20 | 0/20 | 0/20 |
| Incorrect published lessons | Unmeasured | Unmeasured | 0 observed |

The pipeline corrected 28 of 50 photos. On the 24 supported non-diffuse views, strict passes rose from 0 to 21. All six supported diffuse views stayed unwarped and passed. Median latency rose from 7.51 to 8.79 seconds per view. The two live runs include model variability.

All five failures were provider-busy errors. Three affected supported graphs (G06 twice and G08 once), accounting for all 18 missed markers. Two affected G02, which should be rejected. Five review-only views still produced draft tables, all deferred. Keep teacher confirmation mandatory. Prioritize recovery from provider errors and continue counting unresolved errors as failures.

### Separate offline check

All 30 supported reference tables aligned. Moving one y value by a minor tick at a time localized the incorrect row in 150/150 trials. This tests coordinate verification with supplied readings. It does not measure model accuracy. Motion-50 contains repeated simulated views of ten graphs used during development. Real photos, teacher correction time and publication outcomes remain unmeasured.

Run from the backend directory to reproduce the diagnostic and compare the saved live runs.

```bash
.venv/bin/python scripts/check_grid.py
.venv/bin/python scripts/compare_extraction.py \
  .runtime/benchmarks/live-20261227T182740336089Z/report.json \
  .runtime/benchmarks/live-20261227T184603459240Z/report.json
```

## Motion-100 and Fresh-12 · 28 December 2026

[Live comparison by image](motion-100-live-comparison.md)

Motion-100 is a development set of 100 synthetic images with 80 supported graphs, eight missing scales and twelve unsupported charts. The previous run passed 26/100. The new live run passed 76/100, including 58/80 supported graphs. A successful review or rejection is a routing success, not a numerical extraction. None of the 20 negative cases went to extraction, although six received deferred tables and two had service errors.

Of 24 strict failures, 11 were provider errors, 12 were supported graphs deferred to review (four scale, three grid, three marker and two invalid table cases), and one was an incorrect numerical extraction. Both previously passing images that regressed, M046 and M056, had provider errors. Median processing time rose from 5.43 to 6.17 seconds. Provider variability and request spacing limit causal interpretation of the live comparison.

The primary returned HTTP 429 on all 14 calls. The cooldown skipped 86 primary requests. Every final outcome was recorded against the configured fallback. Of the 31 images that encountered at least one busy response, 20 got a non-error response on retry and 11 remained unavailable. Eight machine drafts were refined in the live run. All eight passed. This is a small sample.

### Isolating the changes

Replaying the previous 100 outcomes without new Gemini calls gave 36 strict passes using the revised verifier and 47 with reconstruction. All 26 previous passes were retained. Technical failures remain in the denominator. This diagnostic does not measure the effect of sending a newly rectified picture to Gemini.

The Motion-100 live run started before the final dense-grid change. On M039 the original three-pixel allowance let 1,270 and 1,350 metres pass as aligned instead of 1,280 and 1,360. The final code checks fractional values against local rulings without a three-pixel floor. It reconstructed both values on replay. Retain the original live score for reporting.

### Running the checks

The runner looks for backend/test-data/motion-100 first, then Drishti-Motion-100 at the repository root. Fresh-12 is generated locally with a different renderer. Generation refuses to overwrite an existing directory. Use the existing frozen files for repeats. Each live command sends images to the configured provider and may incur charges. Mock mode is only for testing the runner.

```bash
.venv/bin/python scripts/benchmark_extraction.py --motion-100 --mode live --delay 2
.venv/bin/python scripts/fresh_graphs.py
.venv/bin/python scripts/benchmark_extraction.py --fresh-12 --mode live --delay 2
```

To reproduce the paired comparison and offline checks using the saved reports on this machine, run the following commands.

```bash
before=.runtime/benchmarks/live-20261228T165008617947Z/report.json
after=.runtime/benchmarks/live-20261228T172539838342Z/report.json
.venv/bin/python scripts/compare_extraction.py "$before" "$after"
.venv/bin/python scripts/replay_coordinates.py "$before"
.venv/bin/python scripts/replay_coordinates.py "$after"
.venv/bin/python scripts/check_grid.py
```

The full offline replay of the new run with the final check remained at 76/100. It gained M039 and deferred M086 because the observed marker did not lie close enough to a measured intersection. All 58 drafts routed to extraction in this replay met the numerical criteria. That is a replay result, separate from the live 58/59. On the older Motion-50 reference diagnostic, all 30 supported tables aligned and all 150 one-minor-tick shifts were localized.

### Fresh-12 first live evaluation

[View the complete Fresh-12 report](fresh-12-live.md). The first live evaluation with the final code passed 11/12, including 7/8 supported graphs, 2/2 missing scales sent to review and 2/2 multi-series graphs rejected. The model incorrectly rejected F06, an angled single-series chart. This lost five markers. Recall was 39/44, precision 39/39, and no negative case was routed to extraction. Two review-only cases still received draft tables. Four busy responses recovered. No table required automatic adjustment on this small set.

Fresh-12 uses a separate OpenCV renderer, with six frontal and six angled pages. Its eight supported series are distinct from Motion-100 after normalization. It was generated after implementing the initial changes, without using its scores to tune the detector. Further development should treat these examples as seen. This is a narrow synthetic check of one grid layout. No real phone photos or independently reviewed publication outcomes were measured.

## Motion-100 recovery evaluation · 29 December 2026

[Full comparison by graph](motion-100-recovery-comparison.md)

Strict passes rose from 77 to 95 on the same 100 synthetic inputs. This was a resumed development run. The first 14 results survived an interruption. The runner stopped at image 25 after the last attempted model returned a quota error. Images 26–100 used the additional busy-model routing rule and the revised quota stop rule. The first resume predates checkpoint history tracking. Both saved prefixes were compared with the final JSON and matched exactly, including all failures. The images, references, scoring rules, three model IDs and vision pipeline stayed fixed across the three segments. This is not a clean single-version run or an independent generalization test.

All 76 returned supported drafts were correct under the benchmark tolerance, including all eight supported curved pages. The system deferred all eight missing-scale drafts and rejected 11 of 12 unsupported charts. No negative input reached extraction. Technical failures were M015 (busy), M024, M041 and M053 (timeout), and M025 (quota). Four were supported cases. Median time per image increased from 4.30 to 8.95 seconds. Of 95 passing decisions, 75 came from the first fallback and 20 from the recovery model. The primary did not produce a passing result.

Replaying the baseline predictions with the new preprocessing and reconstruction gave 87 strict passes, with no previously passing cases lost. On an offline test supplying reference data, 80/80 aligned, and the checker identified each of 559 deliberately shifted readings. Scaling both the y axis and all distances by two leaves the marker geometry unchanged. Local OCR flagged 61 of these 80 wrong scales, leaving 19 undetected. On Motion-50, 30/30 wrong scales and 150/150 shifted readings were flagged. These diagnostics are not model accuracy measurements. Teacher checks remain essential.

From the backend folder, run the following to inspect the saved runs and diagnostic.

```bash
before=.runtime/benchmarks/live-20261228T180443684975Z/report.json
after=.runtime/benchmarks/live-20261229T152846909631Z/report.json
.venv/bin/python scripts/compare_extraction.py "$before" "$after"
.venv/bin/python scripts/replay_coordinates.py "$before"
.venv/bin/python scripts/check_grid.py --motion-100
```

## Motion-200 · frozen synthetic holdout

[First live evaluation and layout breakdown](motion-200-first-run.md)

The extractor was unchanged from revision `7f7413f`. The [freeze record](../backend/scripts/motion200-freeze.json) records the source fingerprint, manifest and answer-key hashes, seed and threshold before the first request. The engineering target is at least 180 strict passes and zero unsafe accepts. Each service error counts as a failure. The first run is the holdout result. Once inspected, use these examples for regression testing and reserve a new collection for subsequent generalisation claims.

### Design

A separate Matplotlib Agg renderer draws 200 single-view synthetic images. Each of ten groups has four frontal, four slanted, four curved-page, four shadowed and four reduced-resolution images. Every supported plot starts at zero and uses linear axes with non-decreasing distance. Among 160 supported graphs, 40 have no stop, 94 have one and 26 have two. There are eight layouts with 20 graphs each. Numerical labels are missing from one axis in 20 review cases. The 20 rejection cases include five each of two-series, curved, bar and unconnected scatter plots.

The generator excludes 137 distinct normalized shapes collected from Motion-50, Motion-100, Fresh-12 and local PlotQA answers. It removes redundant collinear points, subtracts the origin, normalizes each axis and rounds to six decimals. Primary paths are unique under this test. Secondary lines in multi-series negatives are distractors. This check does not detect every visual resemblance or establish independence from provider training data. Layouts recur, and the generated references come from the plotting data. These are simulated conditions without human annotation or camera capture.

### Reproduce from backend

Prefer the original archive. Unpack `Drishti-Motion-200.zip` into `test-data/` to obtain `test-data/motion-200/manifest.csv`, `reference.json` and `images/`. Archive SHA-256 is `855c6b329da33f8d29f8f08671a969c87ae6bd0ad0bd21e7995c4ce920be2b95`. The archive and local runs remain outside git.

For a fresh checkout without the archive, generate once with the backend environment and the optional rendering dependency. The original build used Python 3.13.11, Matplotlib 3.11.2, NumPy 2.5.5 and OpenCV 5.1.0. Different platform fonts or JPEG builds can change the bytes. Use the original files if the hashes differ. Do not edit the freeze record to accommodate a mismatch.

```sh
.venv/bin/python -m pip install --target .runtime/motion200-renderer matplotlib==3.11.2 numpy==2.5.5
PYTHONPATH=.runtime/motion200-renderer .venv/bin/python scripts/motion200.py
```

Run the offline tests and the separate verification diagnostic first. The diagnostic supplies exact tables on the 160 supported images and counts capture and verification outcomes. It measures neither Gemini accuracy nor unsafe acceptance.

```sh
.venv/bin/python -m pytest -q tests/test_motion200.py
.venv/bin/python scripts/check_grid.py --motion-200
```

Live evaluation sends images to the configured Gemini models and can incur charges. The runner verifies every file before sending images. It uses the existing capture, extraction, reconstruction and scoring functions. Only the processed image goes to the model. The report includes layouts and viewing conditions. Keep the first report intact. To continue an interrupted run append `--resume path/to/report.json` to the same command. This copies the complete saved prefix including failures into a new run. Partial and mock reports cannot be used as full live comparisons.

```sh
.venv/bin/python scripts/benchmark_extraction.py --motion-200 --mode live --delay 2
```
