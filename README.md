# Drishti AI

**Hear a graph. Explain what happened.**

Drishti AI helps blind and low-vision school students explore graphs by sound, and learn to justify their answers with evidence.
We built it for the GHCI 27 Hackathon (Accessible Learning track).

A teacher uploads a textbook graph. The student hears the axis labels and units, then plays the graph from left to right.
Higher values make higher notes. The student can slow down, replay a section, or use the arrow keys to hear exact values.
An AI Voice Assistant asks guiding questions, and never gives away the answer.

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
4. **Student page** (`#/`): lists the locked graphs, plus two built-in samples that work with no backend at all.
5. **AI Voice Assistant**: the student speaks or types; the assistant replies aloud with one guiding question or hint.

Students only ever get locked graphs, through the backend's `/lessons` endpoint: never the photo, the warnings or
an unchecked table. There is no teacher login yet: run it on the school's own computer or network.
The student page and the teacher page work in English, Hindi and Kannada, warnings and errors included.
Choose the language once in the top bar; it applies to both pages.

**Kannada voice for Chrome (optional):** Chrome has no Kannada voice, so the backend can speak instead. Set it up once in the
`backend` folder (about 107 MB in all), then restart the backend. After that it works without internet and sends nothing out:

```powershell
.venv\Scripts\python -m pip install -r requirements-voice.txt
.venv\Scripts\python scripts\get_kannada_voice.py
```

On a Mac, use `.venv/bin/python` instead. The voice is `kn_IN-google-medium` from
[Piper voices](https://huggingface.co/rhasspy/piper-voices), made from Google's Kannada recordings (CC BY-SA 4.0);
[eSpeak NG](https://github.com/espeak-ng/espeak-ng) (GPL-3.0) turns the text into sounds.

**Voices:** Chrome or Edge must have a voice for the language, or the backend must have one. On Windows, Microsoft Edge has Hindi and Kannada voices; they
need the internet and the right time on the computer's clock. When a voice does not work, the app says so and speaks English.
The Kannada text still needs a check by a Kannada reader.
For where our data comes from and how it is processed, see [docs/data-source-and-processing.md](docs/data-source-and-processing.md).

## Run it

You need Node.js 20 or newer. The student page works on its own with the two sample graphs.

```powershell
cd frontend
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173) in Chrome or Edge.
For the teacher page and teacher-locked graphs, also start the backend in a second terminal
(set it up first as [backend/README.md](backend/README.md) says):

```powershell
cd backend
.venv\Scripts\python -m uvicorn app.main:app --reload
```

The frontend passes `/api/...` calls to the backend on port 8000.

Run the unit tests:

```powershell
cd frontend
npm test
```

## Keyboard controls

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

The tutor never just tells the answer. Each hint goes one step further (the hint ladder):

1. An open question about the sound ("Where does the note go up, and where does it stay level?")
2. A narrower question about what the pitch means here ("a higher note means more distance")
3. Point to one part: "Step from 4 to 7 minutes with the arrow keys. What happens?"
4. Only then explain, using two readings

- **Plain code keeps control.** The backend works out the facts (each part of the line, its rate, the
  steady version) and decides the hint level. Gemini only reads the student's reasoning and words the hint.
- **Every number is checked.** If Gemini's reply has a number that is not in the locked table, or gives
  away a reading too early (levels 1 and 2), the backend throws it away and uses a fixed hint instead.
  The same fixed hints are used when there is no key, or when Gemini is still busy after a second try and a
  backup model. Then the assistant says it could not check the answer, so a right answer never sounds refused.
- **Steady version to compare:** for a graph like bus A, the tutor can offer the same trip at one steady
  speed. Hearing both shows that a steady note means "not moving", not "steady speed".
- **Voice answers** use the browser's speech recognition (Chrome or Edge). What it heard goes into the
  answer box for the student to check and correct before sending; typing always works too.
- **Privacy:** only the answer text and the conversation go to Gemini, never a name. Free-tier requests
  may be used by Google, so this is for demos; before real students use it, switch the key to a paid
  tier, or set `DRISHTI_TUTOR=offline`. Browser voice typing may send audio to Google or Microsoft; the
  screen says so.

## The pilot study

The plan from our proposal: 10 Class 9 motion graphs and 5 blind or low-vision learners. Each learner
answers one set of questions with a **spoken table** and a matched set with **Drishti AI** (order varied),
then a new graph with **coaching off**. Target: at least 4 of 5 learners name the stop and justify it
with two readings.

1. **Student page → "Pilot session"** (for the teacher or helper): type the learner's code (like `L3`,
   never a name; a code without a number is refused), pick the condition, and untick "Coaching on" for
   the final task. Then **Start timing this question**. The graph is fixed until the question is finished.
   - *Spoken table*: the readings as a table; arrows read each one, Space reads them all. No sound graph, no tutor.
   - *Drishti AI*: the sound graph and the tutor (no tutor when coaching is off).
2. The backend times the attempt and logs every control pressed, every answer and every tutor reply.
3. **Teacher page → "Pilot results"**: the measures for both conditions, one card per attempt with
   the final answer, time, hints and what happened, and two marks to set: *right part of the graph?* and
   *justified with two readings?* **Accuracy comes from these marks**; the AI's verdict is only a suggestion.
   Download everything as a CSV spreadsheet.
4. Attempts are deleted automatically after 90 days (`DRISHTI_KEEP_DAYS`), and "Delete all pilot data"
   removes everything when the study ends.

## Project layout

```
frontend/   React + Vite web app: the student's sound player and the teacher's review screen
backend/    Python FastAPI service: upload, Gemini extraction, validation, review, locking, tutor, SQLite
docs/       Notes and design documents
```
