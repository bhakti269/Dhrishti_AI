# Drishti Motion-100 live comparison

One synthetic view per graph. Layouts recur.
The model can vary between calls. This comparison measures the entire pipeline.
Teacher correction, publication outcomes and real phone accuracy are unmeasured.

- Baseline started 2026-12-28T16:50:08.617947+00:00. Recorded models gemini-3.5-flash-lite (100).
- Current started 2026-12-28T17:25:39.838342+00:00. Recorded models gemini-3.5-flash-lite (100).

| Metric | Baseline | Current |
|---|---:|---:|
| Strict pass | 26/100 (26.0%) | 76/100 (76.0%) |
| Decision accuracy | 26/100 (26.0%) | 77/100 (77.0%) |
| Marker recall | 217/559 (38.8%) | 455/559 (81.4%) |
| Marker precision | 217/324 (67.0%) | 455/504 (90.3%) |
| Geometry match | 23/80 (28.7%) | 62/80 (77.5%) |
| Stops match | 33/80 (41.2%) | 67/80 (83.8%) |
| Axis fields | 376/640 (58.8%) | 568/640 (88.8%) |
| Unsafe acceptances | 0/20 (0.0%) | 0/20 (0.0%) |
| Unsafe proposals including deferred drafts | 6/20 (30.0%) | 6/20 (30.0%) |
| Supported views routed to extract | 10/80 (12.5%) | 59/80 (73.8%) |
| Strict pass on supported views | 10/80 (12.5%) | 58/80 (72.5%) |
| Strict pass among supported extractions | 10/10 (100.0%) | 58/59 (98.3%) |
| Technical failures | 37/100 (37.0%) | 11/100 (11.0%) |
| Median seconds per view | 5.426 | 6.171 |

Views changing from fail to pass — 52. Views changing from pass to fail — 2.
Marker, geometry, axis and stop metrics include proposed tables sent for review.
Strict success on a supported graph also requires an extract decision.

## Current decisions by reference

| Expected | Extract | Review | Reject | Error |
|---|---:|---:|---:|---:|
| extract | 59 | 12 | 0 | 9 |
| review | 0 | 7 | 0 | 1 |
| reject | 0 | 0 | 11 | 1 |

## Strict passes by source

| Graph | Expected | Baseline | Current | Current reasons for missed passes |
|---|---|---:|---:|---|
| M001 | review | 1/1 | 1/1 | None |
| M002 | review | 1/1 | 1/1 | None |
| M003 | extract | 0/1 | 0/1 | image_grid (1) |
| M004 | extract | 0/1 | 1/1 | None |
| M005 | review | 0/1 | 1/1 | None |
| M006 | extract | 0/1 | 1/1 | None |
| M007 | extract | 0/1 | 1/1 | None |
| M008 | extract | 0/1 | 1/1 | None |
| M009 | extract | 0/1 | 1/1 | None |
| M010 | extract | 0/1 | 0/1 | provider_busy (1) |
| M011 | extract | 0/1 | 1/1 | None |
| M012 | extract | 1/1 | 1/1 | None |
| M013 | extract | 1/1 | 1/1 | None |
| M014 | extract | 1/1 | 1/1 | None |
| M015 | extract | 0/1 | 1/1 | None |
| M016 | extract | 0/1 | 1/1 | None |
| M017 | extract | 0/1 | 1/1 | None |
| M018 | extract | 0/1 | 1/1 | None |
| M019 | extract | 0/1 | 0/1 | image_scale (1) |
| M020 | review | 1/1 | 1/1 | None |
| M021 | extract | 0/1 | 1/1 | None |
| M022 | extract | 0/1 | 0/1 | image_scale (1) |
| M023 | extract | 0/1 | 1/1 | None |
| M024 | extract | 0/1 | 1/1 | None |
| M025 | reject | 1/1 | 1/1 | None |
| M026 | extract | 0/1 | 1/1 | None |
| M027 | extract | 0/1 | 0/1 | image_invalid (1) |
| M028 | extract | 0/1 | 1/1 | None |
| M029 | reject | 0/1 | 1/1 | None |
| M030 | reject | 1/1 | 1/1 | None |
| M031 | extract | 0/1 | 0/1 | provider_busy (1) |
| M032 | extract | 0/1 | 1/1 | None |
| M033 | extract | 0/1 | 0/1 | provider_busy (1) |
| M034 | extract | 0/1 | 1/1 | None |
| M035 | extract | 0/1 | 0/1 | image_invalid (1) |
| M036 | reject | 1/1 | 1/1 | None |
| M037 | review | 1/1 | 1/1 | None |
| M038 | extract | 0/1 | 1/1 | None |
| M039 | extract | 0/1 | 0/1 | reference mismatch (1) |
| M040 | extract | 1/1 | 1/1 | None |
| M041 | extract | 0/1 | 1/1 | None |
| M042 | extract | 0/1 | 1/1 | None |
| M043 | extract | 0/1 | 1/1 | None |
| M044 | extract | 0/1 | 1/1 | None |
| M045 | reject | 1/1 | 1/1 | None |
| M046 | reject | 1/1 | 0/1 | provider_busy (1) |
| M047 | extract | 0/1 | 1/1 | None |
| M048 | extract | 0/1 | 1/1 | None |
| M049 | review | 1/1 | 1/1 | None |
| M050 | extract | 1/1 | 1/1 | None |
| M051 | extract | 0/1 | 0/1 | image_grid (1) |
| M052 | extract | 1/1 | 1/1 | None |
| M053 | extract | 1/1 | 1/1 | None |
| M054 | extract | 0/1 | 1/1 | None |
| M055 | extract | 0/1 | 1/1 | None |
| M056 | extract | 1/1 | 0/1 | provider_busy (1) |
| M057 | extract | 0/1 | 0/1 | image_scale (1) |
| M058 | reject | 1/1 | 1/1 | None |
| M059 | review | 1/1 | 1/1 | None |
| M060 | extract | 0/1 | 1/1 | None |
| M061 | reject | 1/1 | 1/1 | None |
| M062 | extract | 0/1 | 1/1 | None |
| M063 | extract | 0/1 | 1/1 | None |
| M064 | extract | 0/1 | 1/1 | None |
| M065 | extract | 0/1 | 1/1 | None |
| M066 | extract | 1/1 | 1/1 | None |
| M067 | extract | 0/1 | 1/1 | None |
| M068 | reject | 0/1 | 1/1 | None |
| M069 | extract | 0/1 | 1/1 | None |
| M070 | review | 0/1 | 0/1 | provider_busy (1) |
| M071 | extract | 0/1 | 1/1 | None |
| M072 | extract | 0/1 | 0/1 | provider_busy (1) |
| M073 | reject | 1/1 | 1/1 | None |
| M074 | extract | 0/1 | 1/1 | None |
| M075 | extract | 0/1 | 0/1 | image_markers (1) |
| M076 | extract | 0/1 | 1/1 | None |
| M077 | extract | 0/1 | 1/1 | None |
| M078 | extract | 0/1 | 0/1 | image_markers (1) |
| M079 | extract | 0/1 | 1/1 | None |
| M080 | extract | 0/1 | 1/1 | None |
| M081 | extract | 0/1 | 1/1 | None |
| M082 | extract | 0/1 | 0/1 | provider_busy (1) |
| M083 | extract | 0/1 | 1/1 | None |
| M084 | extract | 0/1 | 1/1 | None |
| M085 | extract | 0/1 | 0/1 | provider_busy (1) |
| M086 | extract | 0/1 | 1/1 | None |
| M087 | extract | 0/1 | 0/1 | image_markers (1) |
| M088 | extract | 0/1 | 1/1 | None |
| M089 | extract | 0/1 | 0/1 | image_scale (1) |
| M090 | extract | 0/1 | 1/1 | None |
| M091 | extract | 1/1 | 1/1 | None |
| M092 | extract | 0/1 | 0/1 | image_grid (1) |
| M093 | extract | 0/1 | 0/1 | provider_busy (1) |
| M094 | extract | 0/1 | 1/1 | None |
| M095 | reject | 1/1 | 1/1 | None |
| M096 | extract | 0/1 | 1/1 | None |
| M097 | reject | 1/1 | 1/1 | None |
| M098 | extract | 0/1 | 0/1 | provider_busy (1) |
| M099 | extract | 0/1 | 1/1 | None |
| M100 | extract | 0/1 | 1/1 | None |

## Current photo checks

- Capture — ready (100)
- Coordinate verification — unverified (15), aligned (59), no table (23), suspicious (3)
