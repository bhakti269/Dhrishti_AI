# GHCI Round 2 — participant pilot protocol

**Protocol:** motion-stop-v1 · **Status:** ready for supervised testing; no real
participant evidence has been collected or verified as part of implementation.

## Research question and endpoint

Can a blind or low-vision learner identify a stop on a distance-time graph and
justify it using two paired graph readings without coaching? Compare the
spoken-table condition with coached Drishti AI on matched stop-identification
tasks. The predeclared transfer target is **at least 4 of 5** learners achieving
both teacher marks on a new graph without coaching. This is a small exploratory
pilot, not a statistically powered trial or a claim of effectiveness.

### Fixed assignment (15 attempts, 5 learners)

| Code | Task 1: Bus A | Task 2: Town bus | Task 3: Delivery cyclist |
|---|---|---|---|
| L1 | Spoken table, no tutor | Drishti, coached | Drishti, no coaching |
| L2 | Drishti, coached | Spoken table, no tutor | Drishti, no coaching |
| L3 | Spoken table, no tutor | Drishti, coached | Drishti, no coaching |
| L4 | Drishti, coached | Spoken table, no tutor | Drishti, no coaching |
| L5 | Spoken table, no tutor | Drishti, coached | Drishti, no coaching |

Condition order is counterbalanced as closely as possible for an odd cohort.
The same two graphs are paired across conditions, and the transfer graph is
different. Difficulty is not identical: the town-bus graph has two valid stops.
Order and practice effects, access preferences, language and transcription time
may influence results; report these as limitations.

Use the ten-lesson Motion catalog for the product demo, but do not show the three
study tasks during familiarization. Use **Guided practice** (the separate local
practice graph) to teach controls, and do not use a study graph for warm-up.

## Before recruiting or collecting data

- Obtain appropriate school/institution permission and any required ethical
  review, guardian permission and learner assent/consent. Participation must be
  voluntary, with the option to stop or decline without affecting education.
  The checkbox in the app is the facilitator's attestation, not a consent form
  or independently verified consent record. Keep actual records under the
  school's approved process, separate from this repository.
- Do not request names, addresses, medical/disability records or contact details
  in Drishti. Only assign L1–L5. Do not include identifying details in answers,
  notes, exports or screenshots. Use the offline tutor and disable browser voice
  input for participant attempts; app/browser text-to-speech availability and
  its possible network behavior should be checked on the actual device.
- Rehearse using **Rehearsal / demo**. Never mark team or synthetic data as real
  participant evidence. Existing historical rows are migrated as rehearsal.
- Check device, volume, keyboard, chosen language and preferred assistive
  technology. Permit accessibility accommodations; document the accommodation
  without personally identifying the learner. The helper may read instructions
  and transcribe exactly, but must not give the answer.

## Conducting each session

1. Start with **python3.13 run.py** (offline tutor), open the teacher page in one
   tab and sign in. Open Student in another tab. Keep the learner on guided
   practice until familiar with controls. Do not preview assessment graphs.
2. In **Pilot session**, enter the assigned L-code and choose **Participant
   study**. Confirm the permission/consent attestation only when true. The app
   automatically loads the next assigned task and starts timing; the server
   rejects wrong order, graph, coaching setting and duplicate tasks.
3. Sign out from the teacher tab, then allow the learner to work. For the
   baseline, the app exposes a spoken table with no tutor. For coached Drishti,
   a sound graph, readings and grounded tutor are available. For transfer, the
   sound graph and readings remain but tutor/coaching are off. Browser voice
   typing is disabled for participant sessions; transcribe verbatim if needed.
4. Save the final answer. If the learner cannot answer voluntarily, record
   that explicitly (e.g. "No answer") and mark both criteria No, rather than
   giving the answer. If disconnected, retain the page and retry save; event
   batches carry IDs and repeated final submissions are idempotent. If the
   learner declines or stops, do not pressure them or enter an invented answer.
5. Sign in again; repeat the same learner code and re-confirm permission to
   start the next assigned task. Do not repeat a failed task to replace the
   result. A finished task cannot be restarted. A participant who withdraws
   can have all their attempts removed with the teacher's withdrawal action.
   Do not delete or replace results to improve reported performance. An
   abandoned/incomplete study must be reported as incomplete. This is a facilitator-led
   study, not a proctored examination or tamper-proof audit log.
6. In **Pilot results → Participant study**, mark each completed attempt
   using the rubric below. Export the participant CSV privately; rehearsal
   data is separately selectable/exportable. The dashboard reports a target
   decision only after all 15 tasks have both marks.

## Scoring rubric (for the teacher, never show to the learner)

| Task graph | Correct interval | Two supporting readings |
|---|---|---|
| Bus A | 4–7 minutes | (4 min, 2 km), (7 min, 2 km) |
| Town bus | 3–5 min **or** 8–10 min | (3 min, 1.5 km), (5 min, 1.5 km) **or** (8 min, 3 km), (10 min, 3 km), matching the stated interval |
| Delivery cyclist | 9–12 minutes | (9 min, 4 km), (12 min, 4 km) |

- **Right part** = Yes if the learner identifies one valid stop interval,
  otherwise No. Accept equivalent correctly converted units and phrasing.
- **Two readings** = Yes if both graph readings are paired correctly and
  support the claimed stop (same cumulative distance at the correct times);
  otherwise No. A guess, a single reading or unrelated readings is not evidence.
- Both Yes = correct. Marking is based on the recorded final answer, not the AI
  verdict. A missing mark remains unassessed, not incorrect. Record deviations
  or accommodations in the note without identities.
- Time is elapsed server time from start to final save, including helper
  transcription, pauses/retries and accessibility interactions. It is not
  pure cognitive processing time. Hints are the highest tutor level reached.

## What to report

- Number started, number finished and number marked out of five people / fifteen
  tasks; disclose missing/withdrawn data.
- Table and coached Drishti correct counts among marked attempts; descriptive
  median elapsed time and mean hint level. For matched marked pairs only,
  report paired accuracy counts and median **Drishti time minus table time**
  (negative means faster with Drishti). No statistical significance claim.
- Transfer correct count out of the fixed five and whether the target was met
  only once all tasks are marked. If incomplete, report the observed count
  and state the outcome is pending.
- Accessibility observations from the accompanying checklist. Clearly identify
  device, browser, assistive technology, language, barriers, workarounds and
  any missing checks. Do not publish identifiable descriptions.
- Keep participant exports on approved private storage. The retention policy
  deletes attempts after 90 days (configurable); if one participant task ages
  out, that participant's full protocol record is purged. Never commit real
  exports or SQLite databases. A selected-source CSV includes source, stage,
  protocol, consent attestation, lesson ID/revision, timings, marks and notes.

## Actual evidence (fill after supervised testing)

| Item | Actual status at implementation |
|---|---|
| Real participant enrollment | Not verified / none collected by this implementation |
| Real completed attempts | Not collected |
| Transfer target | Pending |
| Software protocol tests | Synthetic temporary-database tests only |
| Accessibility checks | See [accessibility-validation.md](accessibility-validation.md) |

No synthetic test result should be included in the GHCI participant-results
section as if it were a real learner result.
