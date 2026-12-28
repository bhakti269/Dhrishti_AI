# Data source and processing approach

Drishti AI does **not train its own AI model**, so it does not need a large training dataset.
It uses Google's Gemini, an already-trained model, for two jobs only: to **read** a graph image into
a table, and to classify ambiguous learner wording so code selects a grounded hint. The numbers, the checks and the
sound are plain code, and a teacher checks every table.

This page explains where our data comes from and what we do with it, step by step.

## 1. Data sources

| # | Source | What it is | Used for | Status |
|---|---|---|---|---|
| 1 | **Teacher uploads** (main source) | A photo or scan of a graph from the class textbook, plus the question the teacher wants to ask | The graphs students actually hear | Built (Phase 2) |
| 2 | **Test images drawn by code** | Graphs we draw with Python, so we know every true value | Measuring how accurately Gemini reads graphs | Built: 7 images |
| 3 | **Hand-checked tables** | Graph tables typed in by hand, in English, Hindi and Kannada | Running the sound player offline, with no key | Built: 2 graphs |
| 4 | **Student answers** | What the student types or says to the tutor (no name, no id) | Choosing the next hint | Built (Phase 4); stored only in a pilot attempt |
| 5 | **Pilot logs** | Learner code (never a name), time taken, controls pressed, answers, hints, the teacher's marks | Showing if students learn | Built (Phase 5), deleted after 90 days |
| 6 | **PlotQA line plots** (public dataset) | 20 line plots drawn from real World Bank data, each with its true values | Scoring how well Gemini reads line graphs, on more graphs than we can draw | Built: `make_plotqa_set.py` |
| 7 | **Motion-50** (test pictures) | 10 distance-time graphs, each in 5 simulated photo views. 3 are NCERT Class 9 figures, 4 are replotted from NCERT tables, 3 are made-up examples | Scoring graph reading on tilted views | In `backend/test-data/motion-50/`; NCERT holds the rights to its figures (see its `README.txt`) |

### Source 1: Teacher uploads
- Graphs come from school textbooks, mainly distance-time and similar line graphs in science and maths.
- The teacher takes a phone photo of the page or uploads a scan (JPEG, PNG or WEBP, up to 10 MB).
  On a phone the teacher page has **Take a photo** and **Choose a photo**; the browser first makes a
  large photo smaller (at most 1600 pixels), so phone photos are never refused for their size.
- The teacher also types the question for the class, for example *"When did bus A stop, and how do you know?"*

### Source 2: Test images with known answers
These are in [`backend/samples/`](../backend/samples/). The script that draws each image lists its true values.

| Image | What it shows | Why |
|---|---|---|
| `bus-a.png` | A clean, straight distance-time graph of a bus | Easy case |
| `photo.jpg` | A cyclist graph printed on a page, then made to look like a phone photo: tilted, uneven light, grain, JPEG blur | Hard, real-life case |
| 5 photos from `make_test_photos.py` | Straight, tilted 6 degrees, taken at an angle, curving into the spine, dim and blurry | One real-life problem each |

Because we know the true values, we can compare them with what Gemini returns and count the errors.
The 5 photos go into `backend/my-photos` with their true values in `answers.json`,
and [`scripts/try_folder.py`](../backend/scripts/try_folder.py) scores every reading.

### Source 3: Hand-checked tables
[`shared/motion-lessons.json`](../shared/motion-lessons.json) holds ten distance–time lessons:
three NCERT table-based replots and seven original Drishti practice examples. The frontend and
backend read the same file, and tests check the six dataset-backed tables against their reference
coordinates and stops. See the [lesson library teacher guide](motion-lesson-library.md) for provenance
and marking evidence. These are reference-checked tables, not a claim of human educator validation.

### Source 6: PlotQA line plots (a public test set)
[PlotQA](https://github.com/NiteshMethani/PlotQA) (Methani et al., WACV 2020) is a public dataset of
plots made from real data such as World Bank indicators, released under **CC-BY-4.0**. Each plot
comes with its true values, so it can be scored like our own test images.

- We downloaded a small copy of its test split from Hugging Face (`martinsinnona/plotqa_2k`, 5.5 MB).
  It is an unofficial copy, so we checked plots against their values by eye.
- [`scripts/make_plotqa_set.py`](../backend/scripts/make_plotqa_set.py) keeps only single-line plots
  with 4 to 9 readings and values up to 10,000 (no `1e9` labels), and writes 20 of them with an
  `answers.json` into `backend/test-data/plotqa/` (its `SOURCE.txt` gives the credit).
- Limits: these are clean computer images, not phone photos of a page; the x axis is years spaced
  evenly like categories; and the values (like 99.39) usually sit between grid lines, unlike a
  textbook graph. So PlotQA tests **reading accuracy**, and real textbook photos are still the main test.

## 2. Processing pipeline

```mermaid
flowchart LR
    A[Teacher uploads<br/>graph photo + question] --> B[1. Clean the image<br/>images.py]
    B --> C[2. Read the graph<br/>Gemini, extractors.py]
    C --> D[3. Check the table<br/>validation.py]
    D --> E[4. Save for review<br/>SQLite, db.py]
    E --> F[5. Teacher checks,<br/>fixes and locks<br/>Phase 3]
    F --> G[6. Turn into sound<br/>sonify.js]
    G --> H[Student hears<br/>the graph]
    H --> I[7. Student answers<br/>tutor.py]
```

### Step 1: Clean the image ([`images.py`](../backend/app/images.py))
- **Check the file:** it must be a real JPEG, PNG or WEBP image, no bigger than 10 MB. We refuse "image bombs" (small files that unpack into huge images).
- **Turn it upright** using the phone's rotation information.
- **Shrink** it to at most 1600 pixels on the longest side. That is enough to read a textbook graph.
- **Straighten a tilted page:** we try angles up to 10 degrees and pick the one that makes the grid lines most level. Tilts under 0.5 degrees are left alone. If we straighten a photo, the teacher is told.
- **Flatten a photo taken at an angle:** when the lines near the sides of the page lean by up to 8 degrees, we make them
  level and upright again. If the evidence is not clear, we leave the page as it is.
- **Improve contrast** so faint grid lines show up better.
- **Save as a new PNG.** This also removes hidden photo details such as camera, place and time.

### Step 2: Read the graph with Gemini ([`extractors.py`](../backend/app/extractors.py))
- The cleaned image goes to the Gemini model with a fixed prompt.
- **Temperature 0**, so the same image gives the same answer.
- **Strict JSON schema:** the model must answer in exactly our table format (title, x axis, y axis, points, notes).
- The prompt says to:
  - read values from the axis scale, not pixels,
  - follow the printed grid, not the edges of the photo,
  - report a point on a grid line exactly (150, not 147),
  - say which values it was unsure about.
- The model is **not allowed to explain** what the graph means. That reasoning is the student's job.
- If the main model is busy or the free limit is used up, we try a fallback model once.
- With no API key, a mock extractor returns a fixed table, so tests and demos work offline.

Example output:

```json
{
  "title": "Distance-time graph of a bus",
  "x_axis": { "label": "Time", "unit": "minutes", "min": 0, "max": 10, "tick_step": 1 },
  "y_axis": { "label": "Distance", "unit": "km", "min": 0, "max": 4, "tick_step": 1 },
  "points": [ {"x": 0, "y": 0}, {"x": 2, "y": 1}, {"x": 4, "y": 2}, {"x": 7, "y": 2}, {"x": 9, "y": 3} ],
  "confidence_notes": ""
}
```

### Step 3: Check the table with plain rules ([`validation.py`](../backend/app/validation.py))
No AI here. These are fixed rules that give the same result every time.

**Tidy up:**
- Write units one way: `min`, `mins` and `minute` all become `minutes`; `metre` and `meters` become `m`.
- Sort the readings from left to right.

**Problems** (block the table until the teacher fixes them):
- An axis has no label or no unit.
- An axis's minimum is not smaller than its maximum, or the tick step is not positive.
- There are fewer than 2 readings.
- Time goes backwards (x does not increase).
- A value lies outside the axis range.

**Warnings** (the teacher should look, but they don't block):
- A value lies between grid lines. We suggest the nearest grid value, but **the code never changes a value by itself**.
  A value exactly halfway (1.5 between 1 and 2) gets no suggestion, because it is often the true value.
- The model said it was unsure about something.
- The photo was tilted and had to be straightened.

### Step 4: Save for review ([`db.py`](../backend/app/db.py))
Each upload becomes one record in a SQLite database with status `NEEDS_REVIEW`:

| Field | Meaning |
|---|---|
| `id` | A unique ID for the graph |
| `status` | `NEEDS_REVIEW`, `LOCKED` or `EXTRACTION_FAILED` |
| `question` | The teacher's question |
| `image_file` | The cleaned PNG, saved in `data/uploads/` |
| `table_json` | The table Gemini read |
| `problems_json`, `warnings_json` | The results of step 3 |
| `extractor` | Which model read it (or `mock`) |
| `created_at` | When it was uploaded |
| `hindi_json`, `kannada_json` | Hindi and Kannada title, question and axis labels typed by the teacher |
| `rotated_by` | How many degrees the photo was straightened |
| `locked_at` | When the teacher locked it (empty while not locked) |

All of this stays on the school's computer and is never committed to git.

### Step 5: Teacher review ([`ReviewScreen.jsx`](../frontend/src/components/ReviewScreen.jsx), Phase 3)
The teacher sees the cleaned image next to the table, fixes any wrong values (a warning offers the
nearest grid value as a one-click suggestion), adds Hindi and Kannada labels, saves (the backend checks the table
again) and **locks** it after ticking "I compared every reading, both axes and the units with the
photo". Only locked tables reach students, through `GET /lessons`. This is our main safety check: AI
can misread a graph, so a person always confirms it.

### Step 6: Turn the table into sound ([`sonify.js`](../frontend/src/lib/sonify.js))
This is ordinary code, not AI, so it is exact and the same every time.
- Time runs left to right: at normal speed, one grid step on the time axis lasts 1 second.
- A higher value gives a higher note, from 220 Hz to 880 Hz (two octaves) in equal musical steps.
- A soft click marks each grid step on the time axis.
- A flat part of the graph gives a steady tone.

### Step 7: The tutor ([`tutor.py`](../backend/app/tutor.py), Phase 4)
- The student types an answer, or speaks it. Spoken words are shown in the answer box to be corrected
  before anything is sent.
- Direct questions (one reading, or how a key works) are answered by plain code from the locked table
  ([`assistant.py`](../backend/app/assistant.py)) and use no hint. Clear ones are not sent to Gemini. For
  the rest, Gemini may only name the kind of question; code still writes the reply.
- Plain code ([`analysis.py`](../backend/app/analysis.py)) works out the facts from the locked table.
  Question-specific rubrics and paired readings ([`grounding.py`](../backend/app/grounding.py))
  verify clear answers against the relevant interval, units and values.
- Gemini receives only the latest ambiguous answer and verified graph context and returns a
  question type and suggested misconception. It cannot write the reply or determine correctness.
- All hints and worked explanations are produced by local templates backed by the stored table.
  If a classification is unavailable or unclear, the tutor gives a local hint and abstains from grading.
  The server keeps the hint ladder for recorded pilot attempts.
- Outside a pilot attempt, nothing about the student is stored. Inside one, the answers and replies
  are logged under the learner's code (step 8).

### Step 8: Pilot logs ([`pilot.py`](../backend/app/pilot.py), Phase 5)
- A teacher or helper starts an attempt with a learner code like `L3`. A code without a number is
  refused, so a plain name cannot be typed in by mistake.
- The backend keeps the time (its own clock), each control pressed, each answer and tutor reply, and the
  final answer. Voice is never stored: only the text the student checked.
- The teacher marks each final answer: the right part of the graph, and two readings as evidence.
  These marks, not the AI, decide accuracy. The results page compares the spoken-table baseline with
  Drishti AI, and counts the final task (coaching off) against the target of 4 of 5 learners.
- Attempts are deleted automatically after 90 days, and the teacher can delete all pilot data at once.
  The CSV export quotes cells that start with `=`, `+`, `-` or `@`, so a spreadsheet never runs them.

## 3. How we check accuracy

Results from 2026-12-20:

| Test | Result |
|---|---|
| `bus-a.png` (clean) | Every value exact. |
| `photo.jpg` (tilted 2.5 degrees), **before** the tilt fix | 6 of 7 values wrong by a few metres: Gemini measured against the photo's edges, not the grid, and the flat "stopped" part came out sloping. **Validation flagged every wrong value.** |
| `photo.jpg`, **after** the tilt fix | 7 of 7 exact. |
| 5 more simulated phone photos | **23 of 23 readings correct** (one photo was read by the fallback model because the main one was busy). |
| 20 PlotQA line plots (public data, see source 6), 2026-12-22 | All 20 read in the end: 5 failed at first and 1 again on retry because the free tier was busy (HTTP 503 or no answer in 40 s), so we retried them. Every plot was read by the fallback model. Of the 19 fair plots: **109 of 114 readings correct, the other 5 close** (within 3%), none wrong. Plot 12 is left out: its picture cuts off the negative values, so they cannot be read. |

What PlotQA taught us:
- Gemini reads clean line graphs well, even when values sit between grid lines (like 43.44).
- **Our checks raised problems on every PlotQA plot**, for two reasons. A year axis has no unit, and our
  rule wants one; and when the line goes above the top label (40), Gemini gives 40 as the axis maximum,
  so the readings look "outside the axis". Both stop the table being locked until the teacher fixes
  them, which is safe, but for year graphs the "no unit" rule may be too strict. Textbook motion graphs
  always have units, so we keep the rule for now.
- The free tier was busy for about 1 request in 4, and the main model never answered. Before a pilot, a paid tier is needed.

The tilt fix has three layers: straighten the photo in plain code (step 1), tell the model to follow
the printed grid (step 2), and warn with a suggested grid value without changing anything (step 3).

All test photos so far are made by code. Real textbook photos are still the real test, and very steep
angles or strong page curls may still fail.

Next step: put **20 to 50 real textbook graph photos**, taken on different phones and in different
light, into `backend/my-photos` with their true values written down by hand, and score them with the
same script. We will report how many values Gemini reads exactly and how many wrong ones the checks catch.

## 4. Privacy and safety

- **Graph reading** sends only textbook graph images. No learner code, pilot ID or conversation
  history is passed to Gemini by the tutor.
- **Ambiguous latest answer text** may be sent to Gemini for classification with the verified
  graph context. Free text may contain personal information; do not include it. The screen explains
  this and text is stored by the school backend only during a pilot attempt (under a code).
- On Gemini's free tier, Google may use requests to improve its products. That is acceptable for our
  team demos only. Before real learners use it, review privacy requirements or set
  `DRISHTI_TUTOR=offline`, which checks evidence and provides local hints.
- **Voice typing** uses the browser's speech service, which may send the audio to Google or Microsoft.
  The screen says so, and typing always works instead.
- Photo details (location, camera, time) are removed before anything is saved or sent.
- The API key is kept only in `backend/.env`, which git ignores.
- Pilot logs use learner codes, never names, and keep only what the pilot measures need. They are
  deleted after 90 days, or at once with "Delete all pilot data". In coaching-off and spoken-table
  attempts nothing is sent to Gemini at all.
- Tutoring responses come from local code and the teacher-locked or reference-checked table,
  not generated model prose. Worked explanations are reserved for the final hint. Unrecognized
  questions and statements may require a teacher's judgment.
