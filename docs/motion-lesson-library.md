# Class 9 Motion — lesson library and teacher guide

The app includes ten immutable, reference-checked distance–time lessons in
English, Hindi and Kannada. They can be explored without a server (graph,
sound, readings and table mode); the backend is required for the tutor and
pilot logging. The same catalog, `shared/motion-lessons.json`, is read by both
the frontend and FastAPI. The catalog is distinct from teacher-uploaded
graphs, which still require review and locking.

## Sources and suggested marking evidence

For the NCERT-derived exercises, the points are from the repository's local
`backend/test-data/motion-50/reference.json`, not newly extracted by Gemini.
Page and table references below follow that dataset's NCERT Class IX Science,
Motion, rationalised 2023–24 edition. Three lessons are table-based NCERT
replots; seven are original Drishti practice examples aligned with the same
topic. None is claimed to be a newly obtained textbook scan or a completed
classroom trial.

Use this table as a teacher aid. Award the evidence mark only when the learner
uses the relevant readings to justify their conclusion. Accept equivalent
correct explanations, not just the wording shown here.

| Lesson | Source | Expected reasoning and example evidence |
|---|---|---|
| Bus A | Existing Drishti sample | Stops from 4 to 7 min; distance is 2 km at both times. |
| Bus B | Existing Drishti sample | Steady speed; e.g. 0 min → 0 km, 2 min → 1 km. The line has the same slope throughout. |
| Train journey | G04; NCERT p. 80, Activity 7.9, Table 7.4 | At the start it is stopped: 0 and 15 min both show 0 km. Time is elapsed since 08:00. |
| Feroz cycling | G05; NCERT p. 81, Activity 7.10, Table 7.5 | Moves during the first five minutes: 0 km to 1 km. The last observation is at 20 min; there is no 25-minute observation. |
| Sania cycling | G06; NCERT p. 81, Activity 7.10, Table 7.5 | Moves in the first interval: 0 min → 0 km, 5 min → 0.8 km. |
| Bus journey through town | G08; original Drishti example | Accept either stop: 3–5 min at 1.5 km or 8–10 min at 3 km. |
| Runner on a track | G09; original Drishti example | Moves during first 10 s: 0 m at 0 s, 20 m at 10 s. |
| Object under observation | G10; original Drishti example | No change during observation: 3 km at 0 and 10 min. The nonzero start is an earlier-travel reading, not motion during the window. |
| Walker on a path | New original practice example | Steady speed: e.g. 0 s → 20 m, 5 s → 30 m. All intervals gain 10 m in 5 s. |
| Delivery cyclist | New original practice example | Remains stopped from 9 to 12 min: 4 km at both times. |

For a matched pilot, choose different but similar stop-identification tasks
(e.g. Bus A and Delivery cyclist), counterbalance the learning conditions,
and use an unseen stop task for transfer. These are suggestions, not
collected pilot results.

## Why four source plots are excluded

The 50-view dataset is an extraction-evaluation dataset, not a lesson count.
Its G01 lacks exact reference vertices, G02 is a curve, and G03/G07 contain
multiple series. They remain in the evaluation dataset to test unsupported
or review-required input; none is silently interpolated, merged or published.
All six supported single-series reference tables retain their exact points,
axis bounds, units and stop intervals. G04 and G05 preserve the source's
elapsed time and missing observation respectively.

## Verification

- The backend tests compare every dataset-derived coordinate, axis setting and
  flat interval against the reference, check all ten tables and translations,
  run the offline hint ladder in the three languages for every lesson, and
  start/finish a pilot attempt in each condition for every lesson.
- The frontend tests check the ten lessons, numeric validity, translations,
  speech descriptions and deterministic graph-to-sound mapping.
- GET /lessons/library exposes the immutable catalog; GET /lessons remains
  teacher-published graphs only. No answer key or pilot results are included
  in the student catalog.
- Human educator review, fluent-speaker translation review, real learner
  testing and extraction accuracy measurements remain separate activities.
