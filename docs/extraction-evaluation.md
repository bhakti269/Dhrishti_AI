# Graph extraction reliability and evaluation

The supported MVP is a **single continuous piecewise-linear graph with numeric linear axes** and strictly increasing x. It is not a general chart reader. Gemini provides a proposed decision and, when supported and readable, a table. Plain code checks the result. A teacher must compare and confirm a graph before publication. Model classification can still be wrong; it is not a mathematical proof of the image's topology.

## Production flow

```mermaid
flowchart TD
    A[Teacher uploads photo] --> B[Validate and preprocess image]
    B --> C[Gemini structured decision]
    C --> D{Decision}
    D -->|Supported and readable| E[Normalize and validate proposed table]
    D -->|Uncertain| F[Manual review required]
    D -->|Unsupported| G[Reject; upload a supported graph]
    D -->|Technical failure| H[Retry or try fallback within request budget]
    H -->|Exhausted| I[Extraction failed]
    F --> J[Clearer reading retry or verified manual entry]
    I --> J
    E --> K[Teacher review]
    J --> K
    K --> L{Valid table and explicit teacher confirmation?}
    L -->|No| K
    L -->|Yes| M[Lock and publish student lesson]
```

- **NEEDS_REVIEW:** a proposed table; even valid tables cannot be published automatically.
- **REVIEW_REQUIRED:** uncertainty; no proposed table. A teacher can retry or manually enter verified readings only for supported input.
- **UNSUPPORTED:** curve, multiple lines, unsupported axes, or non-line graph. The table is discarded even when a contradictory candidate is supplied. Save, retry, and lock are blocked; upload a new supported graph.
- **EXTRACTION_FAILED:** transport, provider, timeout, malformed structured response, or unexpected error. Retry remains available. Invalid JSON gets one retry per model; quota/busy/timeout can switch to the fallback. No unrestricted retries, and raw provider error messages are not shown.
- Numerical safeguards: finite values, at most 100 points, no more than 200 axis intervals, absolute axis limits of 10^12, tick step of at least 10^-6, increasing x, in-range readings, valid labels and units. Frontend tick loops are bounded as defense in depth.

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

Live mode uses GEMINI_API_KEY from the environment or backend/.env and the configured primary/fallback Gemini models. It **never** silently substitutes mock results. Use `--limit 1` to check the configuration, `--delay 10` to space requests, and `--out /path/to/new-directory` to choose a report destination. The default delay is 5 seconds, and one image can use up to four model requests with invalid-response retries. Check API quota and costs before the full run. The script stops on exhausted quota, networking, credential or non-retryable provider errors; an interrupted or partial run is labeled with the actual completed denominator and reason. Do not present a partial run as a full benchmark.

Reports are written under `backend/.runtime/benchmarks/<mode>-<UTC timestamp>/`: `report.md` for the readable summary, `report.json` for full machine-readable scores, and `images.csv` for analysis. These runtime files are ignored by Git. The evaluation validates SHA-256 hashes before submitting image bytes and never includes reference answers or filenames in prompts. Reports identify mode, model(s), reference hashes, elapsed times and outcomes, not API keys.

## What the 50 views measure

Ten underlying graphs, each with five synthetic lighting/tilt/perspective/blur/noise views. Six graphs (30 views) have known single-line coordinates; G01 (5 views) requires review; G02, G03 and G07 (15 views) must be rejected. Reference: [dataset instructions](../backend/test-data/motion-50/README.txt). These are controlled simulated images, not 50 separate real phone photos. G05, G06 and G07 also share data. PlotQA is a separate existing dataset and is not scored by this Motion-50-specific runner.

| Metric | Definition |
|---|---|
| Decision accuracy | Correct extract/review/reject decision; technical failure is never a correct rejection |
| Unsafe acceptance | Reference review/reject returns a candidate table (teacher confirmation is still required) |
| Axis accuracy | Unit (normalized), minimum, maximum, labeled tick interval per axis; 8 checks per supported view |
| Marker precision/recall | Ordered one-to-one x/y matching, 10% of each reference minor tick tolerance; missing and extra points penalized |
| Exact marker recall | Same matching with absolute tolerance 10^-8 |
| Geometry | Linear interpolation agrees at the union of x breakpoints with endpoint coverage and y tolerance; independent from marker recovery |
| Stops | All maximal horizontal intervals match in count and endpoints within x tolerance |
| Strict pass | Correct action; for supported graphs also valid table, all axis fields, full marker precision/recall, geometry and stops |
| Latency | Preprocessing plus extraction plus production validation (excludes report scoring and inter-request delay) |

A missed supported extraction still contributes every expected point and axis field to the denominators. Invalid tables or wrong units earn no point credit. Supported reference minima are zero; other domains require their own reference schema. Metrics are reported by graph and view; avoid treating correlated views as independent evidence. This reference suite was used to guide the prompt, so it is a development benchmark, not a held-out generalization test.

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

## Before the fix: live run on the 40 harder views (28 December 2026)

The other four views of each graph: tilted, taken at an angle, unevenly lit, dim or blurred. `gemini-3.5-flash-lite`, the backup model, gave every final answer again.

**Repeated requests:** in the first pass (17:13 UTC) Gemini answered "busy" (HTTP 503) for 11 of the 40 images, so 28/40 decisions were correct and 12/40 passed. Only those 11 were sent again (17:24 UTC). One was busy again and counts as a failure below. No image that Gemini had answered was repeated.

| Metric | 10 clear views | 40 harder views | All 50 |
|---|---:|---:|---:|
| Decision accuracy | 9/10 | 35/40 | 44/50 |
| Strict pass | 9/10 | 15/40 | 24/50 |
| Unsafe acceptance (review/reject views) | 1/4 | 4/16 | 5/20 |
| Unsupported graphs refused (G02, G03, G07) | 3/3 | 11/12 (one busy) | 14/15 |
| Axis fields | 48/48 | 192/192 | 240/240 |
| Marker recall and precision | 30/30 | 68/120 | 98/150 |
| Geometry match | 6/6 | 4/24 | 10/30 |
| Stops match | 6/6 | 20/24 | 26/30 |

**What went wrong:**

- **Small reading errors.** Every point was found, and every axis was read correctly, but 57 of the 300 x and y values were wrong. The largest error was 4% of the axis (86 m instead of 90 m on an axis to 100).
- **The likely cause is the camera angle.** Errors point one way in each view: on average 2.2% too low in `warm_left` and 1.7% too high in `cool_right`, mostly towards the right side of the graph. The app turned a tilted page straight, but at this point it did not undo the perspective of a page photographed at an angle.
- **G01 should go to manual review, but got a table in all five views.** In two views the table was invalid and could not be locked. In the other three it was valid, so only the warnings and the teacher's check stood between it and students.

**What the teacher sees:** 56 of the 57 wrong values were blocked or had a warning on that exact value, and 34 of those warnings suggested the right value. One wrong value (3.5 km instead of 3.6 km) had no warning of its own, because it was on a grid line. Another 28 warnings were on values that were right. The teacher's comparison with the photo is therefore essential, not a formality.

## After flattening angled photos (28 December 2026)

The app now flattens a photo taken at an angle before Gemini reads it (`estimate_leans` in `backend/app/images.py`). It looks for the lean of the lines near each side of the page, and leaves the page alone unless flattening makes the lines clearly sharper. All 50 views were then run again with the same prompt, models and scoring.

**Repeated requests, same rule as before:** Gemini was busy for 12 of the 50 images (17:40 UTC). Only those were sent once more (17:54 UTC). Five were busy again and count as failures.

| Metric | 10 clear, before | 10 clear, after | 40 harder, before | 40 harder, after |
|---|---:|---:|---:|---:|
| Decision accuracy | 9/10 | 9/10 | 35/40 | 32/40 |
| Strict pass | 9/10 | 9/10 | 15/40 | **32/40** |
| Unsafe acceptance | 1/4 | 1/4 | 4/16 | 3/16 |
| Unsupported graphs refused | 3/3 | 3/3 | 11/12 | 12/12 |
| Exact marker recall | 30/30 | 30/30 | 68/120 | 104/120 |
| Stops match | 6/6 | 6/6 | 20/24 | 20/24 |
| Images lost because Gemini was busy | 0 | 0 | 1 | 5 |

- **All 50 views:** 41/50 strict passes, up from 24/50.
- **No wrong values:** every value was right in all 26 supported views that Gemini answered. Before, 57 of 300 values were wrong.
- **What still fails:** five views were lost because Gemini was busy (one of them G01), and the other four failures are all G01. G01 should go to manual review but still gets a table. Two of those tables were invalid and could not be locked; two were valid, so only the warnings and the teacher's check stand between them and students.
- **Geometry check without AI:** matching each harder view to its clear view, the typical leftover distortion is about 0.1% of the graph. The worst is 1.3% (G10, a graph with one flat line and few clues).
- **Limits:** lines that lean more than 8 degrees are not flattened; `my-photos/3-angle.jpg` is an example. Reading a photo takes about 1 to 2 seconds longer.

**What this does and does not show:** the fix was designed using these same simulated images, so this is not a test on new material. It says nothing yet about real camera photos, curved pages or the primary model; the backup model gave every final answer.

**Still pending:** real camera photos with teacher-verified ground truth, sending graphs like G01 to manual review, and the primary model. Suggested goals (not measured claims): zero unsupported acceptances in this suite, at least 90% marker recall and precision on supported views, and at least 90% strict passes overall. The first and third are not met; recall is 134/150 (89%), just under its goal. Teacher approval and accessibility testing remain mandatory independently of these goals.
