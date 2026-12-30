# Drishti AI backend

Python + FastAPI + SQLite. A teacher uploads a graph photo; the backend reads it into a table with a
vision-language model (Gemini) and checks the table with plain rules. Nothing reaches a student until a
teacher has reviewed and locked the table (Phase 3).

## Set up (once)

The simplest way to run both servers is the [root README launcher](../README.md).
For a manual backend-only setup, use Python 3.13 (3.12+ required). From the
`backend` folder:

macOS/Linux:

```bash
python3.13 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

Windows (PowerShell):

```powershell
py -3.13 -m venv .venv
```
```powershell
.venv\Scripts\python -m pip install -r requirements.txt
```

Add your Gemini API key: copy `.env.example` to `.env` and paste the key after `GEMINI_API_KEY=`.
`.env` is ignored by git. Never put the key anywhere else. Without a key the backend uses the mock
extractor, which always returns the bus A table.

## Run

macOS/Linux:

```bash
.venv/bin/python -m uvicorn app.main:app --reload
```

Windows:

```powershell
.venv\Scripts\python -m uvicorn app.main:app --reload
```

Open http://127.0.0.1:8000/docs to try the endpoints in the browser.
For manual startup configure `DRISHTI_TEACHER_PASSWORD` (12–256 characters) in
private `.env` or the environment. Without it, teacher routes are disabled.
Use `POST /teacher/login` to establish the HttpOnly cookie before calling teacher
routes. See [publication and access details](../docs/teacher-publication.md).

You do not need to activate the virtual environment to run these commands.
If you prefer activation, use `source .venv/bin/activate` on macOS/Linux or
`.venv\Scripts\Activate.ps1` on Windows; the activation script is not Python code.

Manual backend runs default to `backend/.runtime/local`. The root launcher uses
separate seeded demo/live runtimes instead. Existing `backend/data` is not
automatically migrated: to access an older local database, set
`DRISHTI_DATA_DIR` to its absolute directory in your terminal or `.env`.
Prefer copying it to a private directory first, rather than continuing to write
to the tracked demo database. Never commit learner data.

| Endpoint | What it does |
|---|---|
| `GET /health` | Is the backend up, which extractor and model it uses, whether a key is set (never the key itself) |
| `GET /teacher/session`, `POST /teacher/login`, `POST /teacher/logout` | Teacher session status, login with password, revoke session |
| `POST /graphs` | Upload a photo (`file`) and the teacher's `question`; returns the extracted table, problems and warnings |
| `GET /graphs` | All uploaded graphs, newest first |
| `GET /graphs/{id}` | One graph |
| `GET /graphs/{id}/image` | The cleaned image, to compare with the table |
| `PUT /graphs/{id}` | Save the teacher's corrections, Hindi and Kannada text; the table is checked again |
| `POST /graphs/{id}/read-again` | Ask the AI again after a failed reading (for example Gemini busy); keeps the question |
| `POST /graphs/{id}/lock` | Lock a checked graph (needs `{"confirmed": true, "revision": current_revision}`, no problems and a question) |
| `POST /graphs/{id}/unlock` | Take a locked graph away from students so it can be changed |
| `DELETE /graphs/{id}?revision=…` | Delete a graph and its photo; a locked graph must be unlocked first, and pilot results are kept |
| `POST /speech` | A text spoken in Kannada (WAV), when the optional voice is set up |
| `GET /lessons` | **Students:** locked graphs only, in the sound player's format, missing Hindi or Kannada falling back to English |
| `GET /lessons/library` | **Students:** the ten immutable, reference-checked Class 9 Motion practice lessons (also bundled in the frontend) |
| `POST /tutor/turn` | **Students:** one tutor turn for a locked graph or any of the ten built-in Motion lessons; an empty answer asks for a hint, direct questions use no hint, and supported answers are checked against paired graph readings. The response includes `misconception` and `evidence_status`. Logged only with an `attempt_id` (a pilot attempt); refused when its coaching is off |
| `POST /attempts` | **Pilot:** start timing one learner (a code like `L3`, never a name) on one graph, in one condition (`drishti` or `table`) |
| `POST /attempts/{id}/events` | **Pilot:** controls the learner pressed, in batches |
| `POST /attempts/{id}/finish` | **Pilot:** stop the clock and keep the final answer |
| `GET /attempts`, `GET /attempts/summary` | **Teacher:** every attempt, and the pilot measures from the teacher's marks |
| `GET /attempts/{id}/events` | **Teacher:** what happened in one attempt, in order |
| `PUT /attempts/{id}/mark` | **Teacher:** mark the final answer (right part of the graph; two readings as evidence; a note) |
| `GET /attempts/export.csv` | **Teacher:** every attempt as a spreadsheet |
| `DELETE /attempts/{id}`, `POST /attempts/delete-all` | **Teacher:** delete one attempt, or all pilot data (needs `{"confirmed": true}`) |

All graph routes and teacher pilot routes require a teacher session; edit, retry, lock and unlock require the current `revision` in the JSON body. Uploaded student lessons return their revision, which tutor and pilot-start requests send as `lesson_revision`.

Participant attempts are constrained to the [predeclared study protocol](../docs/pilot-study-protocol.md). Existing attempts migrate to rehearsal; real pilot results are never preseeded. GET /attempts/plan/{learner} returns the next assigned task for L1–L5. GET /attempts/summary defaults to participant evidence; pass source=rehearsal for demo data. CSV export accepts the same source filter; omitting it exports both with explicit source columns. Log batches may carry a retry-stable UUID; identical final-answer retries return the original completion. Withdrawing a participant deletes all of their study tasks.

Status of a graph: `NEEDS_REVIEW` → (teacher locks) → `LOCKED` → (teacher unlocks) → `NEEDS_REVIEW`.
`EXTRACTION_FAILED` graphs can be read again or typed in by hand; either makes them `NEEDS_REVIEW`.
A database made by Phase 2 gets the new columns automatically.

## Try extraction on your own photo

```powershell
.venv\Scripts\python scripts\try_extraction.py path\to\photo.jpg
```

Each run uses one request of your free Gemini quota.

Two test images are included (their true values are listed in the scripts that draw them):

- `samples\bus-a.png`: a clean, straight graph. Gemini read it exactly.
- `samples\photo.jpg`: a simulated phone photo of a printed page (tilted 2.5 degrees, uneven light,
  grain). Before the tilt fix, Gemini misread 6 of 7 values by a few metres (it measured against the
  image edges, not the tilted grid) and the flat "stopped" part came out sloping. Validation flagged
  every wrong value. After the fix (2026-12-20) it read all 7 values exactly.

### Test a whole folder

Put photos in `backend\my-photos` (new photos are kept out of git) and run:

```powershell
.venv\Scripts\python scripts\try_folder.py
```

`samples\make_test_photos.py` fills that folder with 5 simulated phone photos, each with a
different problem, plus `answers.json` with their true values, so the script can score them.
Result on 2026-12-20: **23 of 23 readings correct**.

| Photo | Problem it copies | Result |
|---|---|---|
| `1-straight.jpg` | speed-time graph, steps of 2.5 | 4 of 4 (read by the fallback model; the main one was busy) |
| `2-tilted.jpg` | tilted 6 degrees, shadow | 5 of 5, straightened by 6.0 degrees |
| `3-angle.jpg` | photo taken at an angle (trapezium) | 4 of 4 |
| `4-spine.jpg` | page curves into the spine | 5 of 5 |
| `5-dim-half.jpg` | dim and blurry, values halfway between grid lines | 5 of 5, halfway values flagged with no suggestion |

These are made by code. Real textbook photos are still the real test.

## Tilted photos

Three layers, each a safety net for the one before:

1. **Straighten** (`images.py`, plain code, no AI). Grid lines and text lines are horizontal on a
   straight page. The code tries angles from -10 to +10 degrees and keeps the one where the rows of
   the image are sharpest, then turns the photo back. Tilts under 0.5 degrees are left alone.
2. **Prompt** (`extractors.py`). Gemini is told to read every value against the printed grid lines,
   never the image edges, and to report a value on a grid line exactly.
3. **Suggest, never change** (`validation.py`). A value between grid lines gets a warning with the
   nearest grid value as a `suggestion` (none when it is exactly halfway, like 1.5 between 1 and 2,
   because that is often the true value). The teacher decides on the review screen (Phase 3); the
   backend never changes a value by itself. A straightened photo also gets a warning that says so.

Photos taken at an angle and mild page bends are flattened before Gemini reads them (`perspective.py`,
with a simpler method in `images.py` as the fallback). Very steep angles and strong curls may still fail:
curved pages were the weakest group in the [Motion-200 test](../docs/motion-200-first-run.md).

## Test

```powershell
.venv\Scripts\python -m pytest -q
```

The tests use the mock extractor, so they run offline and use no quota.

## How a photo becomes a table

1. `images.py` checks the file (JPEG, PNG or WEBP, at most 10 MB), turns it upright, shrinks it to at
   most 1600 pixels, improves contrast and saves a new PNG. This also drops the photo's metadata, such
   as location.
2. `extractors.py` sends the PNG to Gemini (temperature 0, strict JSON schema). The model only reads
   the graph; the prompt forbids it from explaining what happened. If the main model's free-tier limit
   is used up, it tries the fallback model once.
3. `validation.py` tidies units (`min` becomes `minutes`) and checks the table. **Problems** block
   locking (a value outside the axis, time going backwards, a missing unit). **Warnings** ask the
   teacher to look (a value between grid lines, or something the model said it was unsure about).
4. `db.py` stores the record with status `NEEDS_REVIEW` in the configured runtime's `drishti.db`; the image goes to
   its `uploads/`. Two demo graphs are included in git; new uploads stay
   on this computer. Never commit `drishti.db` after a pilot: it would hold the learners' answers.

## Settings (`backend/.env`)

| Name | Default | Meaning |
|---|---|---|
| `GEMINI_API_KEY` | (empty) | Your key; without it the mock extractor is used |
| `GEMINI_MODEL` | `gemini-3.8-flash` | The model that reads graphs |
| `GEMINI_FALLBACK_MODEL` | `gemini-3.5-flash-lite` | Tried once if the main model's limit is used up |
| `DRISHTI_EXTRACTOR` | `gemini` with a key, else `mock` | Force `mock` for offline demos |
| `DRISHTI_TUTOR` | `gemini` with a key, else `offline` | `offline` checks evidence and chooses local hints: no student text is sent to Gemini |
| `DRISHTI_KEEP_DAYS` | `90` | Pilot attempts older than this are deleted automatically |
| `GEMINI_TUTOR_MODEL` | `gemini-3.5-flash-lite` | The model the tutor asks first, because a student is waiting. If it is busy the tutor asks once more, then tries `GEMINI_MODEL` |

Free-tier note: Google may use free-tier requests to improve its products. Upload only textbook graph
images, never anything about students. The tutor can send ambiguous latest answer text and
verified graph context to Gemini for classification; no learner code, history or pilot ID is
included. Use fictional demo text only and review privacy requirements before involving learners.
Use `DRISHTI_TUTOR=offline` to keep answers local.

### Extraction reliability benchmark

Run `.venv/bin/python scripts/benchmark_extraction.py --mode mock --views all`
for an offline diagnostic, or `--mode live --views diffuse` with a configured
Gemini key for the 10-view live baseline. Use `--views all` for all 50 simulated
views. See [evaluation methodology and report format](../docs/extraction-evaluation.md).

### Grounded tutoring

Run `.venv/bin/python -m pytest -q tests/test_grounding.py tests/test_tutor.py tests/test_assistant.py`
for the local, multilingual evidence checks and simulated Gemini classifications/failures. See
[grounded tutoring architecture and limitations](../docs/grounded-tutoring.md).