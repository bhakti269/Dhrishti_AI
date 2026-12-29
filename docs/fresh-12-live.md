# Fresh-12 extraction benchmark

**Live Gemini evaluation**

Completed 12 of 12 selected views. Stop reason: completed.
12 distinct graph IDs. Repeated layouts or views can be correlated.
Fresh-12 consists of simulated views. This is a development benchmark.
No teacher publication outcomes are measured by this run.

| Metric | Result |
|---|---|
| Refined by measured grid | 0 |
| Non-error results after a busy response | 4 |
| Perspective corrected | 5/12 (41.7%) |
| Decision accuracy | 11/12 (91.7%) |
| Strict end-to-end pass | 11/12 (91.7%) |
| Supported inputs routed to extract | 7/8 (87.5%) |
| Strictly correct among supported extractions | 7/7 (100.0%) |
| Strictly correct among all supported views | 7/8 (87.5%) |
| Unsafe acceptance (review/reject reference returned as extract) | 0/4 (0.0%) |
| Review/reject references with any proposed table, including deferred drafts | 2/4 (50.0%) |
| Axis fields correct | 56/64 (87.5%) |
| Marker recall (10% minor tick tolerance) | 39/44 (88.6%) |
| Marker precision (same tolerance) | 39/39 (100.0%) |
| Exact marker recall | 39/44 (88.6%) |
| Geometry matches | 7/8 (87.5%) |
| Stop matches | 7/8 (87.5%) |
| Median end-to-end latency (s) | 5.707 |

## By photo condition

| Lighting | Decisions | Strict passes | Unsafe accepts |
|---|---|---|---|
| angled | 5/6 | 5/6 | 0 |
| diffuse | 6/6 | 6/6 | 0 |

## By source graph

| Graph | Decisions | Strict passes |
|---|---|---|
| F01 | 1/1 | 1/1 |
| F02 | 1/1 | 1/1 |
| F03 | 1/1 | 1/1 |
| F04 | 1/1 | 1/1 |
| F05 | 1/1 | 1/1 |
| F06 | 0/1 | 0/1 |
| F07 | 1/1 | 1/1 |
| F08 | 1/1 | 1/1 |
| F09 | 1/1 | 1/1 |
| F10 | 1/1 | 1/1 |
| F11 | 1/1 | 1/1 |
| F12 | 1/1 | 1/1 |

## Routing and review

- Capture — ready (12)
- Verification — aligned (7), no table (3), unverified (2)
- Decisions — extract (7), reject (3), review (2)
- Failure codes — unsupported (3), image_scale (2)
- Attempt outcomes — quota (2), table (9), quota_cooldown (10), provider_busy (4), unsupported (3)

See report.json and images.csv for per-view scores, errors, model, and timing.
