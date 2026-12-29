# Motion-50 live comparison

Ten source graphs with five simulated views each. The views are correlated.
The model can vary between calls. This comparison measures the entire pipeline.
Teacher correction, publication outcomes and real phone accuracy are unmeasured.

- Baseline started 2026-12-27T18:27:40.336089+00:00. Recorded models gemini-3.5-flash-lite (50).
- Current started 2026-12-27T18:46:03.459240+00:00. Recorded models gemini-3.5-flash-lite (50).

| Metric | Baseline | Current |
|---|---:|---:|
| Strict pass | 25/50 (50.0%) | 45/50 (90.0%) |
| Decision accuracy | 25/50 (50.0%) | 45/50 (90.0%) |
| Marker recall | 84/150 (56.0%) | 132/150 (88.0%) |
| Marker precision | 84/134 (62.7%) | 132/132 (100.0%) |
| Geometry match | 10/30 (33.3%) | 27/30 (90.0%) |
| Stops match | 23/30 (76.7%) | 27/30 (90.0%) |
| Axis fields | 216/240 (90.0%) | 216/240 (90.0%) |
| Unsafe acceptances | 0/20 (0.0%) | 0/20 (0.0%) |
| Unsafe proposals including deferred drafts | 5/20 (25.0%) | 5/20 (25.0%) |
| Supported views routed to extract | 6/30 (20.0%) | 27/30 (90.0%) |
| Strict pass on supported views | 6/30 (20.0%) | 27/30 (90.0%) |
| Strict pass among supported extractions | 6/6 (100.0%) | 27/27 (100.0%) |
| Technical failures | 4/50 (8.0%) | 5/50 (10.0%) |
| Median seconds per view | 7.511 | 8.789 |

Views changing from fail to pass — 21. Views changing from pass to fail — 1.
Marker, geometry, axis and stop metrics include proposed tables sent for review.
Strict success on a supported graph also requires an extract decision.

## Current decisions by reference

| Expected | Extract | Review | Reject | Error |
|---|---:|---:|---:|---:|
| extract | 27 | 0 | 0 | 3 |
| review | 0 | 5 | 0 | 0 |
| reject | 0 | 0 | 13 | 2 |

## Strict passes by source

| Graph | Expected | Baseline | Current | Current reasons for missed passes |
|---|---|---:|---:|---|
| G01 | review | 5/5 | 5/5 | None |
| G02 | reject | 4/5 | 3/5 | provider_busy (2) |
| G03 | reject | 5/5 | 5/5 | None |
| G04 | extract | 1/5 | 5/5 | None |
| G05 | extract | 1/5 | 5/5 | None |
| G06 | extract | 1/5 | 3/5 | provider_busy (2) |
| G07 | reject | 5/5 | 5/5 | None |
| G08 | extract | 1/5 | 4/5 | provider_busy (1) |
| G09 | extract | 1/5 | 5/5 | None |
| G10 | extract | 1/5 | 5/5 | None |

## Current photo checks

- Capture — ready (50)
- Coordinate verification — unverified (5), no table (18), aligned (27)
