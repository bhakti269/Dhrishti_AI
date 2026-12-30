# GHCI Round 2 — judge demo and submission checklist

## What we built

Drishti AI is an accessible Class 9 Motion learning prototype: a student who cannot
reliably see a textbook graph can explore its values through sound or a spoken/native
table, explain a pattern in their own words, and receive evidence-grounded feedback.
A teacher checks extracted readings before students can access them. The system
records a structured pilot without treating demonstration records as learner evidence.

## Launch and verify

From the repository root, with Python 3.13 and Node.js 22 installed:

~~~bash
python3.13 run.py --judge
~~~

On Windows: `py -3.13 run.py --judge`. Allow internet for the first dependency
installation. Once installed, add `--skip-install`. Open the student URL printed by
the launcher (default http://127.0.0.1:5173/#/). Keep the terminal open. The
teacher password is private: use it yourself, do not show it in screenshots or recordings.

The demo uses mock extraction (always proposes Bus A readings), offline tutoring,
a built frontend, two prepublished graphs and ten built-in lessons. It has no
Gemini key and starts from a fresh database; Ctrl+C cleans up its temporary files.
An abrupt termination can leave an ignored `backend/.runtime/judge-*` directory;
remove only that stopped run's directory if necessary. Existing development and real
pilot records are untouched. The browser may remember language and player
preferences, so use a fresh browser profile for the first-run practice invitation.
The judge mode is a localhost preview, not a production hosting configuration.

Before presenting, run:

~~~bash
python3.13 run.py --verify --skip-install
~~~

This makes a separate temporary database, builds/serves the frontend, exercises the
same API proxy as the browser, and checks authentication, draft isolation, review,
revision conflict, publishing, grounded tutor, rehearsal timing and retry,
teacher marking, separate CSV exports and lesson withdrawal. It exits automatically.
It is an integration check, not an automated browser/screen-reader usability test.
Optional Kannada TTS is verified if its model is installed.

## Presenter script (about five minutes)

For the Round 2 video, use the shorter [demo video script](demo-video-script.md), which shows live Gemini.

| Time | Action | What to explain |
|---|---|---|
| 0:00–0:40 | Open Student; run Guided practice or choose Practice the controls. | Accessible onboarding; graph axes and units, sound, native controls. |
| 0:40–1:40 | Select Bus A in the Motion library; play, arrow-step from 4 to 7 minutes, switch to Table mode. | Pitch represents distance, not speed. The two readings are both 2 km; the bus is stopped. |
| 1:40–2:20 | Type “The bus moved at a steady speed because the sound stayed the same.” Then answer “It stopped from 4 to 7 minutes because the distance stayed 2 km.” | Misconception-specific hint, then verified evidence rather than a generic chatbot verdict. |
| 2:20–3:25 | Sign in as teacher; upload `backend/samples/bus-a.png`, question “When did the bus stop, and how do you know?” Compare the photo, table, axes and units; save, confirm and lock. Return to Student. | Human review is mandatory; draft graphs cannot reach students. Mock extraction demonstrates the workflow, not vision accuracy. |
| 3:25–4:35 | While signed in, start a Rehearsal / demo pilot for fictional code DEMO1. Sign out in the teacher view (use a second tab), explore, finish the answer. Sign back in and mark correctness and two readings. | Tutor verdict and teacher assessment are separate. |
| 4:35–5:00 | Open teacher Pilot results, show rehearsal export and switch to Participant study evidence. | Demo records do not count; actual pilot remains pending. |

Use headphones if practical: the graph then travels from the left ear to the right as time
passes. Record the demo video in stereo to keep this. Typing works without microphone permissions.
If browser voices are missing, use table mode and the visible text;
the optional Kannada Piper model can be installed in advance (README).
Use the browser's screen reader only if it has been rehearsed on the actual machine.
Do not expose real names, answers, credentials or identifying records.

## Technical architecture at a glance

~~~mermaid
flowchart LR
  T[Teacher browser] -->|authenticated upload| A[FastAPI]
  A --> P[Image preparation]
  P --> X[Mock or Gemini extractor]
  X --> V[Validation and review]
  V -->|explicit confirmation and revision| D[(SQLite)]
  D -->|published lesson only| S[Student browser]
  L[Shared Motion library] --> S
  S --> G[Sound and native table]
  S --> H[Grounded tutor]
  H -->|recorded turn only| D
  S -->|recorded attempt only| E[Pilot events]
  E --> D
  D --> R[Teacher results and CSV]
~~~

The tutor uses the verified readings and task rules; provider classification is
optional. Teacher actions require authenticated, origin-checked requests.
The browser sonification is deterministic, and built-in readings are available
without a backend once the frontend is loaded.

## Evidence and final handoff

| Claim | Evidence / status |
|---|---|
| The prototype is runnable keylessly | Launcher and isolated end-to-end smoke check |
| Published lessons are human-verified | Review/lock gate, revision and authentication tests; built-in reference tables |
| Real extraction accuracy | **Partly measured,** on computer-made photos with live Gemini: 146 of 200 photos fully correct, up from 116 for the older version on the same photos. Of the 108 graphs it accepted, 107 were read correctly, and it accepted none of the 40 graphs it should refuse. These photos helped fix two mistakes; on a further 135 unseen photos, 106 were fully correct. See [the results](line-evidence-results.md) and the [earlier run, 114 of 200](motion-200-first-run.md). Real camera photos are pending. See [extraction evaluation](extraction-evaluation.md). |
| Accessible workflow | Implemented controls, browser accessibility/reflow checks documented in [accessibility validation](accessibility-validation.md); manual assistive-technology sessions pending. |
| Learning improvement | **Pending:** consented 5-learner, 15-task pilot; see [study protocol](pilot-study-protocol.md). No fabricated or rehearsal results count. |
| Live provider and voice | Optional; check actual credentials, quotas, network and device before recording. |

Final team checklist:

- [ ] Run the verification command and retain the passing output (no passwords).
- [ ] Rehearse the complete five-minute flow in the browser used for recording.
- [ ] If demonstrating Gemini, run the separate live workflow and accurately label it;
      retain actual evaluation output if making extraction claims.
- [ ] Complete real participant and manual screen-reader validation only with required
      permission and consent; otherwise report them as pending.
- [ ] Record the demo, prepare the pitch and attach the repository according to the
      actual GHCI Round 2 submission instructions.
- [ ] Confirm no credentials, real learner data or misleading study metrics are in shared assets.

These are team handoff checks, not a claim that GHCI has accepted the submission.
