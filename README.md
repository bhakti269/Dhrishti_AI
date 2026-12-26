# Drishti AI

**Hear a graph. Explain what happened.**

Drishti AI helps blind and low-vision school students explore graphs by sound, and learn to justify their answers with evidence.
We built it for the GHCI 27 Hackathon (Accessible Learning track).

A teacher uploads a textbook graph. The student hears the axis labels and units, then plays the graph from left to right.
Higher values make higher notes. The student can slow down, replay a section, or use the arrow keys to hear exact values.
An AI Voice Assistant asks guiding questions and only explains the answer at the final hint.

## Status

| Phase | What | Status |
|---|---|---|
| 0 | Project setup | Done |
| 1 | Sound player for a verified graph table (works offline, no API key) | Done |
| 2 | Backend: upload a graph photo, extract the table with a vision-language model, validate it | Done |
| 3 | Teacher review screen: fix values, then lock the table for the class | Done |
| 4 | AI tutor with a hint ladder, and voice answers | Done |
| 5 | Pilot logging: accuracy, time and hints used; table mode; coaching off | Done |

Phases 0 to 5 exist in code. Nothing is deployed in a school yet: the pilot is the next step.
See [backend/README.md](backend/README.md) to run the backend.

## How a graph reaches a student

1. **Teacher page** (`#/teacher`): the teacher uploads a photo and types the question. Gemini reads it into a table.
2. **Review screen**: the photo sits next to the table. The teacher fixes any value (warnings show the nearest grid
   value as a one-click suggestion), adds Hindi and Kannada text, and saves; the backend checks the table again.
3. **Lock**: only possible with no problems left and a ticked box: "I compared every reading, both axes and the units
   with the photo". A locked graph cannot be changed; the teacher must unlock it, which takes it away from students.
4. **Student page** (`#/`): lists the locked teacher graphs and ten built-in Class 9 Motion practice lessons whose graph and table players work without a backend.
5. **AI Voice Assistant**: the student speaks or types; the assistant replies aloud with one guiding question or hint.

Students only ever get teacher-locked graphs through the backend's `/lessons` endpoint, plus the built-in reference-checked library: never the photo, the warnings or an unchecked table. There is no teacher login yet: run it on the school's own computer or network.
The student page and the teacher page work in English, Hindi and Kannada, warnings and errors included.
Choose the language once in the top bar; it applies to both pages.

**Kannada voice for Chrome (optional):** Chrome has no Kannada voice, so the backend can speak instead. Set it up once in the
`backend` folder (about 107 MB in all), then restart the app. After that it works without internet and sends nothing out.
Run `run.py` once before this, because it creates `.venv`.

macOS / Linux:

```bash
.venv/bin/python -m pip install -r requirements-voice.txt
.venv/bin/python scripts/get_kannada_voice.py
```

Windows (PowerShell):

```powershell
.venv\Scripts\python -m pip install -r requirements-voice.txt
.venv\Scripts\python scripts\get_kannada_voice.py
```

The voice is `kn_IN-google-medium` from
[Piper voices](https://huggingface.co/rhasspy/piper-voices), made from Google's Kannada recordings (CC BY-SA 4.0);
[eSpeak NG](https://github.com/espeak-ng/espeak-ng) (GPL-3.0) turns the text into sounds.

**Voices:** Chrome or Edge must have a voice for the language, or the backend must have one. On Windows, Microsoft Edge has Hindi and Kannada voices; they
need the internet and the right time on the computer's clock. When a voice does not work, the app says so and speaks English.
The Kannada text still needs a check by a Kannada reader.
For where our data comes from and how it is processed, see [docs/data-source-and-processing.md](docs/data-source-and-processing.md).

## Run it — GHCI Round 2 demo

**No Gemini key required.** From the repository root, use Python **3.13** (3.12+
supported by the launcher), Node.js **22 LTS** recommended (20+ required), and Chrome or
Edge. Python 3.13 and Node 25 were verified locally. Internet is needed for the first
dependency installation; the demo itself needs no Gemini requests.

macOS / Linux:

```bash
python3.13 run.py
```

Windows (PowerShell):

```powershell
py -3.13 run.py
```

The launcher creates the virtual environment and installs pinned backend dependencies
and the frontend lockfile when needed. It starts both servers, checks the backend and
frontend API proxy, and prints the URLs once ready. It also prints a temporary private teacher
password unless you set `DRISHTI_TEACHER_PASSWORD` (12–256 characters) in your private
`backend/.env` or environment. Students need no password. Press Ctrl+C to stop both.

| Open | URL |
|---|---|
| Student | http://127.0.0.1:5173/#/ |
| Teacher | http://127.0.0.1:5173/#/teacher |
| API documentation | http://127.0.0.1:8000/docs |

### Judge walkthrough

1. Open the student page and start **Guided practice**, or skip directly to the lessons.
   Practice does not create a learner attempt. Select **Bus A** from the ten-lesson Class 9 Motion library. Play the graph, step through the
   readings, and ask the assistant a question. Try all three languages and table mode.
2. Open the teacher page and sign in using the private launcher/configured password. Two previously locked examples (cyclist distance-time
   and enrollment rate) are ready on the first launch.
3. Upload `backend/samples/bus-a.png`, enter a question, review the values and lock
   it. Return to the student page to see the new lesson.
4. Start a pilot attempt while signed in as teacher in the same browser, using a fictional learner code.
   Sign out in the teacher tab, finish the question as a student, sign back in, then
   open the teacher's Pilot results and export the CSV.

Demo mode always uses the **mock extractor** (which returns the Bus A table regardless
of the image) and the local grounded tutor. It tests the product workflow, not live
AI extraction accuracy. Browser speech recognition may require internet and microphone
permission; typing is always available.

### Live Gemini demo (optional)

Copy `backend/.env.example` to `backend/.env` and fill in your own
`GEMINI_API_KEY`. The file is ignored by Git. Optional model overrides are documented
in that file. Then run (use `py -3.13` on Windows):

```bash
python3.13 run.py --live
python3.13 run.py --live --live-tutor
```

The first command enables live graph extraction and keeps the tutor offline.
The second also enables Gemini tutoring. Use only fictional demo answers with a
free-tier key; check privacy requirements before involving real learners.
The health endpoint reports the mode but never the key. A configured key does not
guarantee that the provider's model, quota or network is available.

### Setup, troubleshooting and tests

- `python3.13 run.py --setup-only`: install/check dependencies without starting.
- `python3.13 run.py --skip-install`: validate existing dependencies and start without package downloads.
- If ports 8000/5173 are busy, stop your earlier servers or run
  `python3.13 run.py --backend-port 8001 --frontend-port 5174`.
- If your default Python is too old, use the explicit Python 3.13 command above.
  If an existing virtual environment uses an unsupported Python, recreate it with 3.13.
- Demo and live data are independent and persisted under `backend/.runtime/demo`
  and `backend/.runtime/live` (ignored by Git). The bundled examples are seeded only
  on first startup; changes survive restarts. No pilot results are prepopulated.
- Earlier versions stored local data under `backend/data`. That directory remains
  untouched; existing data is not silently migrated. See the backend README for
  manual startup and accessing existing data.

Run backend tests (macOS/Linux; on Windows substitute `.venv\Scripts\python.exe`):

```bash
cd backend
.venv/bin/python -m pytest -q
```

From the repository root, run frontend checks:

```bash
cd frontend
npm test
npm run lint
npm run build
```

For separate frontend/backend processes and API details, see the
[backend README](backend/README.md) and [frontend README](frontend/README.md).

## Class 9 Motion practice library

Ten reference-checked lessons ship with the application in English, Hindi and Kannada.
Three are based on NCERT tables already recorded in our local evaluation dataset;
seven are original Drishti examples aligned with Class 9 Motion. Curved,
multi-line and unresolved figures remain extraction-test inputs, not lessons.

The same catalog (`shared/motion-lessons.json`) drives the offline graph and table
players and the backend tutor/pilot. See [the teacher guide and reference evidence](docs/motion-lesson-library.md).
Teacher-published graphs remain separate from the immutable practice library.

## Keyboard controls

### First-time guided practice

On the first visit, choose **Start guided practice** or **Skip for now**. The four-step guide uses a
separate practice graph (not one of the ten Motion lessons):

1. Read the graph's title, axes and units with Graph info.
2. Play the graph, or switch to Table mode and read the rows instead.
3. Move to an individual time/distance reading.
4. Review the accessibility controls and choose a lesson.

The guide can be exited at any time and reopened with **Practice the controls**. It never starts a
pilot attempt or sends the practice graph to the tutor. The selected lesson is restored on exit.
The device remembers only whether the invitation was dismissed/completed and the language, app voice, table
and speed preferences; no learner codes, answers or practice progress are saved. If local storage
is blocked, the guide and graph player still work. A real screen-reader user can turn app voice
off at the invitation or inside practice and use the native table and buttons.

### Using shortcuts

Shortcuts are active **only while the graph player itself has keyboard focus**, avoiding
interference with navigation, forms and assistive technology outside it. Tab moves between
native controls. In guided practice, **Go to graph player** moves focus to the player, and
Escape or **Return to practice instructions** returns focus to the current step.

| Key | Action |
|---|---|
| Space | Play or pause the whole graph |
| I | Hear the graph information (title, axes, units) |
| Left / Right arrow | Step to the previous or next reading; hear its tone and its value |
| Home / End | Go to the first or last reading |
| [ and ] | Mark the start and end of a section at the current reading |
| R | Replay the marked section |
| S | Switch between normal and slow speed |
| L | Next language: English, Hindi, Kannada |
| V | App voice on or off (off when you use a screen reader) |
| T | Table mode: the readings as a table, without the sound graph (Space reads the whole table) |
| A | Go to the answer box (Escape comes back to the graph) |
| M | Speak your answer (press again to stop); check the words, then press Enter |
| H | Ask the assistant for a hint |
| C | Hear a steady version to compare, once the assistant offers it |

## How the sound works

All the sound is ordinary code, not AI, so it is exact and the same every time.

- Time runs left to right: at normal speed, one grid step on the time axis lasts one second (two when slow).
- The value is mapped to pitch in equal musical steps over two octaves (220 Hz to 880 Hz), because people hear pitch on a logarithmic scale.
- A soft click marks each grid step on the time axis.
- A flat part of the graph (the same value at two times) gives a steady tone.

## How the AI Voice Assistant works

The student speaks (M key) or types, checks the words, and presses Enter. The assistant replies in the
chat and aloud, in English, Hindi or Kannada. It does two jobs:

- **Tutoring:** for an answer, or anything that needs reasoning, it gives one hint (below).
- **Direct questions:** one reading ("What is the distance at 4 minutes?"), how a key works ("How do I
  play it slowly?"), or what it can do. Plain code writes these replies from the locked table
  ([`assistant.py`](backend/app/assistant.py)), so they are never guessed and use no hint. It does not
  answer the teacher's question this way. If a question is about something else, it says so and repeats
  the teacher's question (this needs Gemini; without it the student gets a normal hint).

The tutor first helps the learner reason. Each hint goes one step further (the hint ladder):

1. An open question about the sound ("Where does the note go up, and where does it stay level?")
2. A narrower question about what the pitch means here ("a higher note means more distance")
3. Point to one part: "Step from 4 to 7 minutes with the arrow keys. What happens?"
4. Only then explain, using two readings

- **Plain code keeps control.** Question-specific rubrics and unit-aware coordinate pairing verify
  clear answers from the locked graph. A correct answer needs the relevant claim and two matching
  readings. An uncertain answer receives a hint, not an assumed verdict.
- **Gemini classifies, never writes the answer.** It can suggest which misconception to address
  when a student's wording is ambiguous. The response and hint level are assembled by code in all
  three languages. Correctness, numbers, pairings and explanations never depend on model prose.
- **Offline and recovery:** direct questions, clear answers, and explicit hints work locally.
  Timeouts, quota, malformed classifications or unavailable Gemini use the same local tutor.
  Arbitrary teacher questions without a recognized rubric receive exploratory hints, not automatic grades.
- **Misconceptions:** pitch versus speed, rest versus zero distance, value versus rate,
  mismatched units/readings, wrong interval/trend, and missing evidence receive targeted hints.
  See [grounded tutoring and regression evidence](docs/grounded-tutoring.md).
- **Steady version to compare:** for a graph like bus A, the tutor can offer the same trip at one steady
  speed. Hearing both shows that a steady note means "not moving", not "steady speed".
- **Voice answers** use the browser's speech recognition (Chrome or Edge). What it heard goes into the
  answer box for the student to check and correct before sending; typing always works too.
- **Privacy:** only when language interpretation is needed does Gemini receive the latest answer text
  and verified graph context, not the conversation history, learner code or pilot ID. Free text may
  contain personal information: never include it. Use offline mode with real learners until privacy
  requirements are reviewed. Browser voice typing may separately send audio to a speech service.

## The pilot study

The plan from our proposal: 10 Class 9 motion graphs and 5 blind or low-vision learners. Each learner
answers one set of questions with a **spoken table** and a matched set with **Drishti AI** (order varied),
then a new graph with **coaching off**. Target: at least 4 of 5 learners name the stop and justify it
with two readings.

1. **Student page → "Pilot session"** (for the signed-in teacher or helper): type the learner's code (like `L3`,
   never a name; a code without a number is refused), pick the condition, and untick "Coaching on" for
   the final task. Then **Start timing this question**. The graph is fixed until the question is finished.
   - *Spoken table*: the readings as a table; arrows read each one, Space reads them all. No sound graph, no tutor.
   - *Drishti AI*: the sound graph and the tutor (no tutor when coaching is off).
2. The backend times the attempt and logs every control pressed, every answer and every tutor reply.
3. **Teacher page → "Pilot results"**: the measures for both conditions, one card per attempt with
   the final answer, time, hints and what happened, and two marks to set: *right part of the graph?* and
   *justified with two readings?* **Accuracy comes from these marks**; the tutor's feedback is only a suggestion.
   Download everything as a CSV spreadsheet.
4. Attempts are deleted automatically after 90 days (`DRISHTI_KEEP_DAYS`), and "Delete all pilot data"
   removes everything when the study ends.

For the complete access boundary, publication revisions, and deployment limitations,
see [Teacher protection and safe publication](docs/teacher-publication.md).

## Project layout

```
frontend/   React + Vite web app: the student's sound player and the teacher's review screen
backend/    Python FastAPI service: upload, Gemini extraction, validation, review, locking, tutor, SQLite
shared/     Shared reference-checked Motion lesson catalog
docs/       Notes and design documents
```
