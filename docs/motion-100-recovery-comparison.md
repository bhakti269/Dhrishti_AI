# Drishti Motion-100 live comparison

One synthetic view per graph. Layouts recur.
The model can vary between calls. This comparison measures the entire pipeline.
Teacher correction, publication outcomes and real phone accuracy are unmeasured.

- Baseline started 2026-12-28T18:04:43.684975+00:00. Recorded models gemini-3.5-flash-lite (100).
- Current started 2026-12-29T14:41:05.686359+00:00. Recorded models gemini-3.5-flash-lite (75), gemini-3.1-flash-lite (23), gemini-3.8-flash (2).
- The run resumed after images 14 and 25. Both saved prefixes were verified. Busy-model routing and the quota stop rule changed after image 25. See [evaluation details](extraction-evaluation.md).

| Metric | Baseline | Current |
|---|---:|---:|
| Strict pass | 77/100 (77.0%) | 95/100 (95.0%) |
| Decision accuracy | 77/100 (77.0%) | 95/100 (95.0%) |
| Marker recall | 462/559 (82.6%) | 535/559 (95.7%) |
| Marker precision | 462/517 (89.4%) | 535/535 (100.0%) |
| Geometry match | 64/80 (80.0%) | 76/80 (95.0%) |
| Stops match | 69/80 (86.2%) | 76/80 (95.0%) |
| Axis fields | 592/640 (92.5%) | 608/640 (95.0%) |
| Unsafe acceptances | 0/20 (0.0%) | 0/20 (0.0%) |
| Unsafe proposals including deferred drafts | 5/20 (25.0%) | 8/20 (40.0%) |
| Supported views routed to extract | 60/80 (75.0%) | 76/80 (95.0%) |
| Strict pass on supported views | 60/80 (75.0%) | 76/80 (95.0%) |
| Strict pass among supported extractions | 60/60 (100.0%) | 76/76 (100.0%) |
| Technical failures | 9/100 (9.0%) | 5/100 (5.0%) |
| Median seconds per view | 4.297 | 8.95 |

Views changing from fail to pass — 23. Views changing from pass to fail — 5.
Marker, geometry, axis and stop metrics include proposed tables sent for review.
Strict success on a supported graph also requires an extract decision.

## Current decisions by reference

| Expected | Extract | Review | Reject | Error |
|---|---:|---:|---:|---:|
| extract | 76 | 0 | 0 | 4 |
| review | 0 | 8 | 0 | 0 |
| reject | 0 | 0 | 11 | 1 |

## Strict passes by source

| Graph | Expected | Baseline | Current | Current reasons for missed passes |
|---|---|---:|---:|---|
| M001 | review | 1/1 | 1/1 | None |
| M002 | review | 1/1 | 1/1 | None |
| M003 | extract | 0/1 | 1/1 | None |
| M004 | extract | 1/1 | 1/1 | None |
| M005 | review | 0/1 | 1/1 | None |
| M006 | extract | 1/1 | 1/1 | None |
| M007 | extract | 1/1 | 1/1 | None |
| M008 | extract | 1/1 | 1/1 | None |
| M009 | extract | 1/1 | 1/1 | None |
| M010 | extract | 1/1 | 1/1 | None |
| M011 | extract | 1/1 | 1/1 | None |
| M012 | extract | 1/1 | 1/1 | None |
| M013 | extract | 1/1 | 1/1 | None |
| M014 | extract | 0/1 | 1/1 | None |
| M015 | extract | 1/1 | 0/1 | provider_busy (1) |
| M016 | extract | 1/1 | 1/1 | None |
| M017 | extract | 1/1 | 1/1 | None |
| M018 | extract | 1/1 | 1/1 | None |
| M019 | extract | 0/1 | 1/1 | None |
| M020 | review | 0/1 | 1/1 | None |
| M021 | extract | 1/1 | 1/1 | None |
| M022 | extract | 0/1 | 1/1 | None |
| M023 | extract | 0/1 | 1/1 | None |
| M024 | extract | 1/1 | 0/1 | timeout (1) |
| M025 | reject | 1/1 | 0/1 | quota (1) |
| M026 | extract | 1/1 | 1/1 | None |
| M027 | extract | 0/1 | 1/1 | None |
| M028 | extract | 1/1 | 1/1 | None |
| M029 | reject | 1/1 | 1/1 | None |
| M030 | reject | 1/1 | 1/1 | None |
| M031 | extract | 1/1 | 1/1 | None |
| M032 | extract | 1/1 | 1/1 | None |
| M033 | extract | 1/1 | 1/1 | None |
| M034 | extract | 1/1 | 1/1 | None |
| M035 | extract | 0/1 | 1/1 | None |
| M036 | reject | 1/1 | 1/1 | None |
| M037 | review | 1/1 | 1/1 | None |
| M038 | extract | 0/1 | 1/1 | None |
| M039 | extract | 1/1 | 1/1 | None |
| M040 | extract | 1/1 | 1/1 | None |
| M041 | extract | 1/1 | 0/1 | timeout (1) |
| M042 | extract | 1/1 | 1/1 | None |
| M043 | extract | 1/1 | 1/1 | None |
| M044 | extract | 1/1 | 1/1 | None |
| M045 | reject | 1/1 | 1/1 | None |
| M046 | reject | 1/1 | 1/1 | None |
| M047 | extract | 1/1 | 1/1 | None |
| M048 | extract | 1/1 | 1/1 | None |
| M049 | review | 1/1 | 1/1 | None |
| M050 | extract | 1/1 | 1/1 | None |
| M051 | extract | 0/1 | 1/1 | None |
| M052 | extract | 1/1 | 1/1 | None |
| M053 | extract | 1/1 | 0/1 | timeout (1) |
| M054 | extract | 1/1 | 1/1 | None |
| M055 | extract | 1/1 | 1/1 | None |
| M056 | extract | 1/1 | 1/1 | None |
| M057 | extract | 0/1 | 1/1 | None |
| M058 | reject | 1/1 | 1/1 | None |
| M059 | review | 0/1 | 1/1 | None |
| M060 | extract | 1/1 | 1/1 | None |
| M061 | reject | 1/1 | 1/1 | None |
| M062 | extract | 1/1 | 1/1 | None |
| M063 | extract | 1/1 | 1/1 | None |
| M064 | extract | 1/1 | 1/1 | None |
| M065 | extract | 1/1 | 1/1 | None |
| M066 | extract | 1/1 | 1/1 | None |
| M067 | extract | 0/1 | 1/1 | None |
| M068 | reject | 1/1 | 1/1 | None |
| M069 | extract | 1/1 | 1/1 | None |
| M070 | review | 1/1 | 1/1 | None |
| M071 | extract | 1/1 | 1/1 | None |
| M072 | extract | 1/1 | 1/1 | None |
| M073 | reject | 1/1 | 1/1 | None |
| M074 | extract | 1/1 | 1/1 | None |
| M075 | extract | 0/1 | 1/1 | None |
| M076 | extract | 1/1 | 1/1 | None |
| M077 | extract | 1/1 | 1/1 | None |
| M078 | extract | 0/1 | 1/1 | None |
| M079 | extract | 1/1 | 1/1 | None |
| M080 | extract | 1/1 | 1/1 | None |
| M081 | extract | 1/1 | 1/1 | None |
| M082 | extract | 1/1 | 1/1 | None |
| M083 | extract | 1/1 | 1/1 | None |
| M084 | extract | 1/1 | 1/1 | None |
| M085 | extract | 0/1 | 1/1 | None |
| M086 | extract | 0/1 | 1/1 | None |
| M087 | extract | 0/1 | 1/1 | None |
| M088 | extract | 1/1 | 1/1 | None |
| M089 | extract | 0/1 | 1/1 | None |
| M090 | extract | 1/1 | 1/1 | None |
| M091 | extract | 1/1 | 1/1 | None |
| M092 | extract | 0/1 | 1/1 | None |
| M093 | extract | 0/1 | 1/1 | None |
| M094 | extract | 1/1 | 1/1 | None |
| M095 | reject | 1/1 | 1/1 | None |
| M096 | extract | 0/1 | 1/1 | None |
| M097 | reject | 1/1 | 1/1 | None |
| M098 | extract | 1/1 | 1/1 | None |
| M099 | extract | 1/1 | 1/1 | None |
| M100 | extract | 1/1 | 1/1 | None |

## Current photo checks

- Capture — ready (100)
- Coordinate verification — unverified (8), aligned (76), no table (16)
