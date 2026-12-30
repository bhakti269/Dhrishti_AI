# Drishti AI

**Hear a graph. Explain what happened.**

Drishti AI helps blind and low-vision school students explore graphs by sound, and learn to justify their answers with evidence.
We built it for the GHCI 27 Hackathon (Accessible Learning track).

A teacher uploads a textbook graph. The student hears the axis labels and units, then plays the graph from left to right.
Higher values make higher notes. The student can slow down, replay a section, or use the arrow keys to hear exact values.
An AI Voice Assistant asks guiding questions and only explains the answer at the final hint.

## Round 2 readiness

**Runnable prototype, not a proven classroom intervention.** The implemented experience includes:

| Capability | Implementation |
|---|---|
| Graph interpretation | Image preprocessing, mock / Gemini extraction, validation and supported-graph rejection |
| Teacher workflow | Private sign-in, review, revision checking, explicit publication and withdrawal |
| Accessible learning | Guided practice, ten reference-checked Motion lessons, sonification, keyboard and table modes, English/Hindi/Kannada |
| Grounded tutoring | Evidence-based answers, misconception-specific hints, optional Gemini classification |
| Pilot measurement | Consent-gated five-learner study, matched baseline/assisted tasks and uncoached transfer; separate rehearsal records |
| Submission | One-command isolated judge demo, production frontend build, end-to-end verification and cross-platform CI |

No real participant results are claimed. Live evaluations cover simulated views and generated Class 9 motion graphs
([results and limits](docs/extraction-evaluation.md)). See the
[judge walkthrough and evidence checklist](docs/judge-demo.md) before submission.

## How a graph reaches a student

1. **Teacher page** (`#/teacher`): select a photo, frame one graph and enter the question. After the capture checks, Gemini reads the crop into a table in live mode.
2. **Review screen**: the photo sits next to the table. The teacher fixes any value (warnings show the nearest grid
   value as a one-click suggestion), adds Hindi and Kannada text, and saves; the backend checks the table again.
3. **Lock**: only possible with no problems left and a ticked box: "I compared every reading, both axes and the units
   with the photo". A locked graph cannot be changed; the teacher must unlock it, which takes it away from students.
4. **Student page** (`#/`): lists the locked teacher graphs and ten built-in Class 9 Motion practice lessons whose graph and table players work without a backend.
5. **AI Voice Assistant**: the student speaks or types; the assistant replies aloud with one guiding question or hint.

Students only ever get teacher-locked graphs through the backend's `/lessons` endpoint, plus the built-in reference-checked library: never the photo, the warnings or an unchecked table. Teacher review, images, publication and pilot results require a private teacher session. The launcher binds both servers to localhost; this is not a public multi-school deployment.

### Teacher photo check

Drag a rectangle or use the four keyboard-accessible sliders. Keep the axis labels,
units and complete plotted line. The full file goes to the Drishti backend for
preflight, so remove sensitive content before selecting the image. Preflight does
not create a draft or send the photo to Gemini. Upload checks the crop again,
then stores and reads only the cleaned crop. Changing the crop resets confirmation.

- **Ready** means no obvious capture issues were detected. It says nothing about
  whether the graph is supported or the readings are accurate.
- **Check** means inspect the warning and confirm readability or retake the photo.
- **Retake** blocks extraction even with confirmation. Adjust the crop or replace the photo.

For a clear, enclosed grid, Drishti can correct perspective and mild page bends
before sending the cropped image to the graph reader. It checks the grid again
after correction. Ambiguous photos keep the usual deskewed view. Capture
warnings and teacher confirmation still apply. On corrected drafts, choose
**Compare before** to check the unwarped crop, then **Show corrected** to
resume marker review. The local numeric reader flags a conflicting printed scale when enough labels are legible. Always check the numbers and units. Both versions are private to teachers and are deleted
with the graph. Unattended benchmarks defer capture warnings to review.

Drishti can refine a machine estimate when each detected marker sits on a
grid intersection and the readings differ by less than one subdivision.
Check both the previous value and the adjustment in the teacher review.
Saving a teacher edit never runs this automatic adjustment.

For teacher photo overlays, Motion-50 and Motion-100 live comparisons, separately annotated
phone photos and the read-only publication audit, see the
[extraction evaluation guide](docs/extraction-evaluation.md).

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
python3.13 run.py --judge
```

Windows (PowerShell):

```powershell
py -3.13 run.py --judge
```

The launcher creates the virtual environment and installs pinned dependencies
when needed. Judge mode builds and serves the actual production frontend, creates a fresh
temporary database, checks both servers, and prints a private, randomly generated teacher
password and the URLs. The password is independent of any local configuration. Students
need no password. Participant enrollment is blocked. Press Ctrl+C to stop both servers
and discard the rehearsal database. Nothing from previous demo or live runs is imported.

| Open | URL |
|---|---|
| Student | http://127.0.0.1:5173/#/ |
| Teacher | http://127.0.0.1:5173/#/teacher |
| API documentation | http://127.0.0.1:8000/docs |

### Judge walkthrough

See [the timed presenter script and submission checklist](docs/judge-demo.md).

1. Open the student page and start **Guided practice**, or skip directly to the lessons.
   Practice does not create a learner attempt. Select **Bus A** from the ten-lesson Class 9 Motion library. Play the graph, step through the
   readings, and ask the assistant a question. Try all three languages and table mode.
2. Open the teacher page and sign in using the private launcher password. Two previously locked examples (cyclist distance-time
   and enrollment rate) are ready on the first launch.
3. Upload `backend/samples/bus-a.png`, enter a question, review the values and lock
   it. Return to the student page to see the new lesson.
4. Start a **Rehearsal / demo** pilot attempt while signed in as teacher in the same browser, using a fictional learner code.
   Sign out in the teacher tab, finish the question as a student, sign back in, then
   open the teacher's Pilot results, select Rehearsal / demo, and export the CSV. Participant evidence remains empty.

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

### Add a graph from a phone

1. Put the phone and this computer on the same Wi-Fi. If the Wi-Fi blocks devices from
   seeing each other (many public networks do), turn on the phone's hotspot and connect
   the computer to it instead.
2. Start with `python3.13 run.py --phone` (add `--live` for Gemini reading). The launcher
   prints a **Phone** address such as `http://192.168.1.23:5173/#/teacher`.
3. Open that address in the phone's browser and sign in as the teacher.
4. Under **Upload a graph** press **Take a photo** (opens the back camera) or
   **Choose a photo** (the phone's saved photos). Check the preview, type the question
   and press **Upload and read**.

The browser makes a large photo smaller (at most 1600 pixels on its longer side) before
sending it, so a 12 to 200 megapixel photo uploads quickly and is not refused for its size.
With `--phone` anyone on that network can open the app while it runs; teacher pages still
need the password. The phone gets the built app, not the development server. The first
time, Windows may ask to allow Node.js through the firewall: allow it for private networks.
The microphone needs HTTPS on a phone, so voice input stays a computer feature here.

On the computer itself, **Take a photo** shows the laptop's own camera on the page: hold the
page up to it, press **Take the photo now**, and check the preview. A laptop camera has far
less detail than a phone's, so use the phone for small print.

### Setup, troubleshooting and tests

- `python3.13 run.py --verify --skip-install`: build the frontend, run an isolated end-to-end HTTP smoke check and exit.
- `python3.13 run.py`: persistent local demo/development and consented pilot workflow (offline tutor).
- `python3.13 run.py --setup-only`: install/check dependencies without starting.
- `python3.13 run.py --skip-install`: validate existing dependencies and start without package downloads.
- `python3.13 run.py --phone`: also let a phone open the app, so a teacher can photograph a graph
  (see [Add a graph from a phone](#add-a-graph-from-a-phone)). Works with `--live` and `--judge`.
- If ports 8000/5173 are busy, stop your earlier servers or run
  `python3.13 run.py --judge --backend-port 8001 --frontend-port 5174`.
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

### Starting without seeing the screen

Browsers allow no sound before the first key press or tap. So the first key press on the student page
(or a tap on an empty place) speaks a short welcome: what the page is for, the question, and four keys. Voice comes first: F and J
are the two keys with a raised line on most keyboards, so F (hands-free) and J (hear all the keys) can be found by touch.
After that, Tab says the name of each control it reaches, and the answer box says how to answer.

This is for students without a screen reader. V turns the app voice off for a screen reader, which
already does this. On a phone, finding buttons by touch needs TalkBack or VoiceOver, and the welcome says so.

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

While the app voice is on, the letter keys work anywhere on the student page except in lists and
text boxes. With the app voice off (for a screen reader), shortcuts are active **only while the graph
player itself has keyboard focus**, avoiding interference with assistive technology. Tab moves between
native controls. In guided practice, **Go to graph player** moves focus to the player, and
Escape or **Return to practice instructions** returns focus to the current step.

| Key | Action |
|---|---|
| Space | Play or pause the whole graph |
| I | Hear the graph information (title, axes, units) |
| Q | Hear the question again |
| N | Next graph |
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
| F | Hands-free: the first press says where the sound goes, the second starts listening, a third stops |
| J | Hear all the keys |

## How the sound works

All the sound is ordinary code, not AI, so it is exact and the same every time.

- Time runs left to right: at normal speed, one grid step on the time axis lasts one second (two when slow).
- The value is mapped to pitch in equal musical steps over two octaves (220 Hz to 880 Hz), because people hear pitch on a logarithmic scale.
- With headphones or stereo speakers, the sound also travels from left to right: the first reading is on the left, the last on the right. A single reading or a replayed section is heard at its own place. Left to right shows time only, so the sound keeps travelling while the bus is stopped.
- Both ears always get some of the sound, so one earbud is enough. With one earbud the graph gets louder or softer as it travels; turn on mono audio in the device's accessibility settings to avoid that.
- A soft click marks each grid step on the time axis.
- A flat part of the graph (the same value at two times) gives a steady tone.

## How the AI Voice Assistant works

Run `backend/.venv/bin/python scripts/benchmark_voice.py` from the repository root
to check voice controls and graph readings. See the [voice benchmark](docs/voice-reliability.md)
for the baseline, recording instructions and limits of the results.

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
- **Voice answers** use browser recognition or the selected transcription service. What it heard goes into the
  answer box for the student to check and correct before sending; typing always works too.
- **Privacy:** only when language interpretation is needed does Gemini receive the latest answer text
  and verified graph context, not the conversation history, learner code or pilot ID. Free text may
  contain personal information: never include it. Use offline mode with real learners until privacy
  requirements are reviewed. Browser voice typing may separately send audio to a speech service.

## Accounts and hands-free learning

Run `python3 run.py` from the repository root. Sign in at `#/login` with
`teacher` and the private password printed by the launcher.
To keep a bootstrap password set DRISHTI_ADMIN_PASSWORD or DRISHTI_TEACHER_PASSWORD
in backend/.env (12–256 characters). Direct Uvicorn runs do not generate passwords.
The app has no page for managing accounts: the `teacher` login is configured at
startup. An `admin` login also exists and opens the same teacher pages. Each runtime has its own accounts.db and eight-hour
sessions. Judge mode uses a temporary database. Keep runtime files private.

Students and guests can explore published lessons and use the tutor. Teachers
also manage graphs, publication and study results. This is a shared local classroom with no per-school isolation.

For natural commands, launch with `python3.13 run.py --live --live-tutor` and a configured
Gemini key. In **Voice controls**, select **Understand natural requests with Gemini**
before enabling hands-free. Try “Hey Drishti, could you show numbers instead of music?”
or “Could you take me to the second lesson?”
If listening is already on, stop listening before changing the setting.

Familiar phrases like “Can I hear it?”, “Chalu karo” and “Wait, wait” work without
the Gemini command classifier. Speech recognition still needs a working provider.
The optional classifier receives unfamiliar command text and language during the
awake window, including any personal details spoken in that text. Audio transcription
is configured separately. The classifier cannot submit or erase answers, start recording,
publish lessons or change accounts. Unclear requests get a prompt to rephrase.
Classification is off in offline tutor mode, judge mode and pilot sessions.

### A voice-only lesson after activation

On the student page, activate **Start voice lesson** and allow microphone
access if prompted. Browser or operating system prompts may need touch or
assistive technology. With hands-free already enabled, say “Hey Drishti,
start voice lesson”. Leave app voice on for spoken guidance, or use a screen
reader and headphones. Say “voice on” to restore app speech.

Drishti starts with a sound check. Answer after each spoken prompt. Try “You’re
speaking a little fast” and then “Yes, I can hear you”. The app adjusts its
speech for this session only. A screen reader keeps its own speed. If the
student is new to graphs, Drishti explains the first reading of the selected
lesson. Otherwise it offers a guided walkthrough. The student can ask for
a repeat or go straight to a lesson command. Silence does not trigger reminders.
Recognised setup answers stay out of grading. Other phrases use the usual
chat routing, which can send them to the tutor.

1. Say “list lessons”. Hear three titles at a time. Say “more lessons”,
   “previous page” or “open lesson two”.
2. Say “walk me through this graph”, “pause”, “next reading” or “give me a hint”.
3. Say “I'm ready to answer”. Wait for the prompt, then speak your answer.
   Drishti reads it back. Say “try again” to replace it, “clear answer” to
   discard it, or “submit answer” to send it. “Cancel” during a replacement
   keeps the previous draft. Outside dictation, ordinary live chat still
   sends questions and answers automatically.
4. Say “what next?” for guidance, “my progress” for a count, “next lesson”
   to continue, or “stop listening” to finish.

Only correct answers with verified evidence count toward completion. Each
lesson revision counts once in the open student session. The count resets
when leaving the student page, reloading or changing accounts. It is separate
from pilot records. Lessons without a supported grading rubric can still
be explored and do not receive automatic completion credit.

### Live tutor chat

Open the floating assistant and choose **Start live chat**, or enable hands-free and
say “Hey Drishti, start live chat”. This switches from commands to automatic submission.
Wait for **Listening** between turns. No wake word or submit command is needed.
Try “play the graph”, “pause”, “give me a random reading”, “what about four minutes?”,
“explain the axes” and “resume”. Graph controls run locally. Questions go to the
existing grounded tutor one at a time. Replies appear in the log and are spoken
when app voice is on. With a screen reader, headphones can prevent feedback.

Browser recognition can display interim words. Local Whisper previews longer clips
when the recorder supports it. Cloud clips are transcribed only after recording ends.
Clip recording stops after a short pause or at 12 seconds. Only final text goes to
the tutor. Use **End live chat**, say “stop listening”, or close the panel to stop.
Hiding the tab also ends live chat. Live chat is unavailable during practice and
pilot sessions. The separate **Speak** button still lets you check a draft first.

### Interrupting Drishti

In live chat say **pause**, **stop**, or **Hey Drishti** on its own during
narration. Wait for Listening before asking the next question. The Interrupt
button works during narration and while the tutor is thinking. During playback
it becomes Pause. Resume continues the graph from the saved position, without
restarting a canceled sequence or requesting a queued hint.

The microphone remains on during narration. The selected speech service can
hear the speaker output. Drishti accepts only short interruption phrases in
this window and drops matches found in its own narration. Use headphones to
reduce echo. If the reply includes “stop”, try “pause” instead. Recognition
speed depends on the browser or transcription service. The button works
without waiting for transcription. Say “stop listening” to end live chat.

### Switching between tutoring and controls

Live chat and the typed assistant use the same controls as hands-free. Try
“Walk me through this graph” to hear the axes, slow playback and a grounded
hint. In table mode Drishti reads the table instead. During playback, ask
“What's the reading here?” to hear the verified point at or just before the
cursor. “Go back a little” moves back one reading. “Resume” plays from that row.
A new live request during playback cancels remaining steps, including a queued hint.

- A specific or random reading returned by the tutor selects that verified row.
  “Next” and “what does that mean?” then use it. Missing values never move the cursor.
- In live chat, “open lesson two” keeps listening and starts a fresh lesson log.
  An unsent typed answer blocks spoken lesson changes. Selecting a lesson manually
  ends live chat.
- In hands-free command mode, address a direct question explicitly, for example
  “Hey Drishti, give me a random reading”. Use live chat for automatic submission
  of arbitrary questions and answers. During narration the microphone accepts interruption controls only.
- The optional Gemini command setting is shared by the two modes. Local controls
  and recognized reading requests bypass the command classifier. If it cannot
  classify a live chat message, the regular grounded tutor handles it.

### Multi-step voice commands

Say “Hey Drishti, open lesson two, explain the axes, play it slowly and then give me a hint.”
The app announces the selected lesson and question, describes its axes, switches to
slow speed, plays the graph and requests a grounded hint when playback finishes.
Use sound mode for speed controls. “Switch to sound mode” can be a step too.

- Combine up to six actions. A lesson change must come first and a hint must come
  last. Supported middle steps are graph description, repeating the question,
  sound or table mode, playback speed, playback and reading navigation.
- Familiar combinations work locally. The optional Gemini classifier handles
  other phrasing. The entire list is checked before execution. No sequence may
  submit, clear or save answers, or change lessons over an unsent draft.
- Say “stop” or “cancel” during a sequence. Completed actions stay in effect.
  Hiding the tab or taking over with a manual control also cancels pending steps.
  Each step has a two-minute timeout. Practice and pilot sessions use single actions.
- With app speech turned off, say “continue” after your screen reader finishes
  each announcement, or use the Continue button. Graph playback advances automatically.
- While running a sequence the microphone can hear app narration. Only local
  stop and continue controls are accepted during execution. Your selected speech
  recognition provider may process this audio. No new Gemini command classification
  runs during a sequence.

### Comparing readings in conversation

In live chat or the typed assistant, open bus A and ask “What is the distance
at four minutes?”, “And at seven?”, then “Why are both the same?” Drishti
checks the two verified rows and all recorded points in between. It asks a
guiding question without grading the comparison or advancing the hint ladder.
Try “what was the earlier reading?”, “compare them” or “repeat that”.

The active comparison uses the last two distinct readings in the order you
asked for them. Each row reference expires after two minutes. A missing reading
clears the pair. Closing the assistant, ending live chat, hiding the page and
changing lessons or accounts clear the references too. Say “forget those
readings” to reset them while keeping the visible chat. The comparison stays
in page memory. Neither the pair nor the transcript is sent to the command
classifier. This feature is disabled during practice and pilot sessions.

### Follow-up requests

Drishti remembers the last relevant activity on this device for two minutes.
After 60 seconds of silence, Drishti says once that it is resting; say “Hey Drishti” again. Closing the assistant,
hiding the tab, switching accounts or stopping hands-free clears the reference.
Changing lessons replaces it with the new lesson. The command classifier receives
only the current phrase and language. The existing tutor handles hints separately.

| Try saying | What happens |
| --- | --- |
| “Again” after a reading, marked section or hint | Repeats the same content without advancing or requesting another hint |
| “The previous one” or “the next one” | Moves among readings, lessons, practice steps or existing tutor replies according to the recent activity |
| “What does that mean?” after a reading | Compares it with the preceding reading, or explains the units at the first point |
| “Explain that” after a question or tutor reply | Requests the next grounded hint without sending the draft |
| “A little slower” | Slows graph playback or repeats spoken content more slowly with the app voice |
| “No, the other one” after changing modes | Switches between table and sound |
| “I didn't understand anything” | Starts with the axes and first reading |

Local follow-ups include “फिर से”, “पिछला वाला”, “ಮತ್ತೊಮ್ಮೆ” and “ಅದರ ಅರ್ಥ ಏನು”.
If the reference is missing, ask for a specific action such as “previous reading”.
Follow-ups do not automatically clear a draft or submit it. Screen-reader speech
speed remains controlled by the screen reader.

Open **Voice controls → Enable hands-free** and grant microphone access on
localhost or HTTPS. Say “Hey Drishti, open lesson two”, “table mode”, “next reading”,
“hint”, “answer four minutes”, “read answer”, then “submit answer”. Say “ask”
followed by a question to draft a tutor message. “Help” reads the command list.
After pressing F twice, commands and questions need no name until 60 quiet seconds have passed. “Close assistant” returns to wake mode. “Stop listening” turns off hands-free.
After 60 quiet seconds without a command use the wake phrase again. Enable once per
page visit. Recognition pauses for hidden tabs and dictation. During narration, hands-free listens for interruptions only.
Participant studies keep voice input disabled. English has the full command set.
Hindi and Kannada cover the main commands: the graph, readings, hints, lessons, the answer box and
turning listening off. Many natural ways
of saying them work, such as “मेरा उत्तर भेज दो” or “ನನ್ನ ಉತ್ತರ ಕಳುಹಿಸಿ”. Say “मदद” or “ಸಹಾಯ” to hear them. A native reader still needs to check these phrases.

- The browser can send ambient sound to its recognition provider. Installed
  browser speech packs are preferred. If the speech service fails, use **Install
  offline speech** where supported, then retry. Device dictation also works in
  the text box.
- To bypass browser recognition, install `backend/.venv/bin/python -m pip install -r backend/requirements-stt.txt`
  then run `backend/.venv/bin/python backend/scripts/get_whisper.py` from the repo root.
  Alternatively set DRISHTI_STT_MODEL_DIR to an existing multilingual faster-whisper
  CTranslate2 model folder (including model.bin and tokenizer files). Restart.
  The server processes short clips locally and removes temporary audio. No model
  downloads at runtime. With a remote server, audio travels to that server.
- Optional cloud transcription needs DRISHTI_STT_CLOUD=1, GEMINI_API_KEY,
  `python3 run.py --live` and **Use Gemini for voice input**. This sends microphone
  clips to Gemini and can incur API usage. Local transcription takes precedence.
  Judge mode disables Gemini. Server recording uses up to 12 seconds per request or dictation,
  with silence detection for commands and two-second clips during a sequence. Pause between commands during processing.
  Avoid cloud listening around sensitive conversations.

## The pilot study

The proposal targets five blind or low-vision learners and the Class 9 Motion
library. The participant study uses a fixed three-task sequence per learner:
spoken-table baseline, coached Drishti (order alternated for L1–L5), and an
unseen coaching-off transfer graph. Target: at least 4 of 5 identify a stop
and justify it with two readings. **Real participant testing is pending.**

- Open **Student → Pilot session** while signed in as teacher/helper in another
  tab. The default **Rehearsal / demo** source records practice without counting
  it toward study evidence. For authorized participants only, choose
  **Participant study**, use L1–L5 and confirm required permission/consent.
  The next task is assigned automatically, and the server prevents repeats.
- Participant attempts require offline tutoring and disable browser voice typing.
  Sign out from the teacher tab before the learner works. A helper may transcribe
  verbatim; never supply the answer.
- **Teacher → Pilot results** separates rehearsal and participant data, shows
  progress out of 15 tasks, matched-pair measures and the transfer target.
  Mark both criteria using the scoring rubric. The target stays pending until all
  15 tasks are finished and marked. Export the selected dataset as CSV.
- Data expires after 90 days by default (DRISHTI_KEEP_DAYS); withdrawing a
  participant deletes all their study attempts. Keep real data private.

Read the [participant protocol and scoring rubric](docs/pilot-study-protocol.md)
before real testing. [Accessibility validation](docs/accessibility-validation.md)
contains the verified software checks, manual test checklist, observation template
and reproducible browser smoke command (cd frontend && npm run test:accessibility).

For the complete access boundary, publication revisions, and deployment limitations,
see [Teacher protection and safe publication](docs/teacher-publication.md).

## Project layout

```
frontend/   React + Vite web app: the student's sound player and the teacher's review screen
backend/    Python FastAPI service: upload, Gemini extraction, validation, review, locking, tutor, SQLite
shared/     Shared reference-checked Motion lesson catalog
docs/       Notes and design documents
```
