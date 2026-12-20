# Drishti AI

**Hear a graph. Explain what happened.**

Drishti AI helps blind and low-vision school students explore graphs by sound, and learn to justify their answers with evidence.
We built it for the GHCI 27 Hackathon (Accessible Learning track).

A teacher uploads a textbook graph. The student hears the axis labels and units, then plays the graph from left to right.
Higher values make higher notes. The student can slow down, replay a section, or use the arrow keys to hear exact values.
An AI tutor asks guiding questions, and never gives away the answer.

## Status

| Phase | What | Status |
|---|---|---|
| 0 | Project setup | Done |
| 1 | Sound player for a verified graph table (works offline, no API key) | Done |
| 2 | Backend: upload a graph photo, extract the table with a vision-language model, validate it | Done |
| 3 | Teacher review screen: fix values, then lock the table for the class | Done |
| 4 | AI tutor with a hint ladder, and voice answers | Planned |
| 5 | Pilot logging: accuracy, time and hints used | Planned |

Phases 0 to 3 exist in code. Everything after that is a plan.
See [backend/README.md](backend/README.md) to run the backend.

## How a graph reaches a student

1. **Teacher page** (`#/teacher`): the teacher uploads a photo and types the question. Gemini reads it into a table.
2. **Review screen**: the photo sits next to the table. The teacher fixes any value (warnings show the nearest grid
   value as a one-click suggestion), adds Hindi text, and saves; the backend checks the table again.
3. **Lock**: only possible with no problems left and a ticked box: "I compared every reading, both axes and the units
   with the photo". A locked graph cannot be changed; the teacher must unlock it, which takes it away from students.
4. **Student page** (`#/`): lists the locked graphs, plus two built-in samples that work with no backend at all.

Students only ever get locked graphs, through the backend's `/lessons` endpoint: never the photo, the warnings or
an unchecked table. There is no teacher login yet: run it on the school's own computer or network.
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
| L | Switch between English and Hindi |

## How the sound works

All the sound is ordinary code, not AI, so it is exact and the same every time.

- Time runs left to right: at normal speed, one grid step on the time axis lasts one second (two when slow).
- The value is mapped to pitch in equal musical steps over two octaves (220 Hz to 880 Hz), because people hear pitch on a logarithmic scale.
- A soft click marks each grid step on the time axis.
- A flat part of the graph (the same value at two times) gives a steady tone.

## Project layout

```
frontend/   React + Vite web app: the student's sound player and the teacher's review screen
backend/    Python FastAPI service: upload, Gemini extraction, validation, review, locking, SQLite
docs/       Notes and design documents
```
