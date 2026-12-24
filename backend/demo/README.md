# Bundled demo graphs

`graphs.json` is a snapshot of the two teacher-locked graph records already
included with this repository (cyclist distance-time and primary-school
enrollment rate), with their text in English, Hindi and Kannada. Their matching original uploads are the tracked PNGs in
`backend/data/uploads`. This snapshot contains graph information only, not
learner attempts or answers.

The launcher initializes each new runtime from these records and images.
Existing runtime databases are never overwritten or reseeded. The original
`backend/data/drishti.db` is retained for compatibility but is neither used
nor changed by the launcher.
