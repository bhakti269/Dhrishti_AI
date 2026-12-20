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
| 3 | Teacher review screen: fix values, then lock the table for the class | Planned |
| 4 | AI tutor with a hint ladder, and voice answers | Planned |
| 5 | Pilot logging: accuracy, time and hints used | Planned |

Phases 0 to 2 exist in code. Everything after that is a plan.
The backend (Phase 2) is not connected to the sound player yet; Phase 3 connects them through the teacher review screen.
See [backend/README.md](backend/README.md) to run the backend.
For where our data comes from and how it is processed, see [docs/data-source-and-processing.md](docs/data-source-and-processing.md).

## Run the sound player

You need Node.js 20 or newer.

```powershell
cd frontend
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173) in Chrome or Edge.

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

- Time runs left to right: at normal speed, one minute on the graph lasts one second.
- The value is mapped to pitch in equal musical steps over two octaves (220 Hz to 880 Hz), because people hear pitch on a logarithmic scale.
- A soft click marks each unit on the time axis.
- A flat part of the graph (the same value at two times) gives a steady tone.

## Project layout

```
frontend/   React + Vite web app (the student's sound player)
backend/    Python FastAPI service: upload, Gemini extraction, validation, SQLite
docs/       Notes and design documents
```
