# Motion-50 live comparison

Ten source graphs with five simulated views each. The views are correlated.
The model can vary between calls. This comparison measures the entire pipeline.
Teacher correction, publication outcomes and real phone accuracy are unmeasured.

- Baseline started 2026-12-26T14:30:36.147432+00:00. Recorded models gemini-3.5-flash-lite (50).
- Current started 2026-12-27T18:27:40.336089+00:00. Recorded models gemini-3.5-flash-lite (50).

| Metric | Baseline | Current |
|---|---:|---:|
| Strict pass | 21/50 (42.0%) | 25/50 (50.0%) |
| Decision accuracy | 38/50 (76.0%) | 25/50 (50.0%) |
| Marker recall | 81/150 (54.0%) | 84/150 (56.0%) |
| Marker precision | 81/127 (63.8%) | 84/134 (62.7%) |
| Geometry match | 8/30 (26.7%) | 10/30 (33.3%) |
| Stops match | 20/30 (66.7%) | 23/30 (76.7%) |
| Axis fields | 200/240 (83.3%) | 216/240 (90.0%) |
| Unsafe acceptances | 5/20 (25.0%) | 0/20 (0.0%) |
| Unsafe proposals including deferred drafts | 5/20 (25.0%) | 5/20 (25.0%) |
| Supported views routed to extract | 25/30 (83.3%) | 6/30 (20.0%) |
| Strict pass on supported views | 8/30 (26.7%) | 6/30 (20.0%) |
| Strict pass among supported extractions | 8/25 (32.0%) | 6/6 (100.0%) |
| Technical failures | 7/50 (14.0%) | 4/50 (8.0%) |
| Median seconds per view | 6.63 | 7.511 |

9 previously failing views passed. 5 previously passing views failed.
Marker, geometry, axis and stop metrics include proposed tables sent for review.
Strict success on a supported graph also requires an extract decision.

## Current decisions by reference

| Expected | Extract | Review | Reject | Error |
|---|---:|---:|---:|---:|
| extract | 6 | 21 | 0 | 3 |
| review | 0 | 5 | 0 | 0 |
| reject | 0 | 0 | 14 | 1 |

## Strict passes by source

| Graph | Expected | Baseline | Current | Current reasons for missed passes |
|---|---|---:|---:|---|
| G01 | review | 0/5 | 5/5 | None |
| G02 | reject | 5/5 | 4/5 | provider_busy (1) |
| G03 | reject | 5/5 | 5/5 | None |
| G04 | extract | 1/5 | 1/5 | image_grid (4) |
| G05 | extract | 0/5 | 1/5 | image_grid (4) |
| G06 | extract | 1/5 | 1/5 | image_grid (4) |
| G07 | reject | 3/5 | 5/5 | None |
| G08 | extract | 1/5 | 1/5 | image_grid (3), provider_busy (1) |
| G09 | extract | 1/5 | 1/5 | image_grid (1), image_invalid (1), provider_busy (2) |
| G10 | extract | 4/5 | 1/5 | image_grid (4) |

## Current photo checks

- Capture — ready (50)
- Coordinate verification — unverified (26), no table (18), aligned (6)
