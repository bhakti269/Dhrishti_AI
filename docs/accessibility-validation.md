# Accessibility validation — GHCI Round 2

**Validation type:** engineering checks and an isolated browser smoke test.
**Date:** 27 December 2026. Not an accessibility certification, formal WCAG
audit, or evidence of learner effectiveness.

## Verified engineering checks

| Check | Method | Observed result |
|---|---|---|
| Keyboard bypass | Chrome accessibility tree and Tab/Return | Skip to main content received first focus; Return focused main content |
| Guided practice | Keyboard activation, I and Tab | Practice heading received focus; I updated instructions and enabled Continue; Tab exited graph player |
| Return from practice | Chrome interaction | Focus returned to graph player, selected lesson restored |
| Screen-reader mode | V, T, Right in player | App voice disabled; status had polite live region; table showed ordered rows; Right updated the live-status text to 2 min, 1 km |
| Table semantics | Browser accessibility tree + component tests | Named table, units, column headers and current row exposed |
| Languages | Hindi, Kannada, English selector | Document language and translated table captions/labels changed |
| Narrow screen | Chrome viewport 320 CSS px | Student table page width 320 px; teacher evidence page width 320 px; wider data tables scroll within named regions |
| Representative contrast | Browser computed dark palette and static light/dark palette tests | Dark body 16.22:1, muted on surface 9.47:1, primary button 9.72:1, focus on surface 9.30:1; both palettes passed representative text/focus assertions |
| Teacher session | Isolated browser login/logout | Evidence dashboard gated; empty participant evidence correctly shown |
| Study setup / completion | Disposable SQLite database, synthetic participant-code test | Start disabled before attestation; assigned table baseline displayed without tutor or microphone; answer saved; dashboard 1/15 completed, 0 marked, target pending. Test database removed. |

The browser checks used the installed Chrome with a disposable local backend
and no external AI calls. They do not imply that a blind user has completed
the experience. The password, synthetic answer and database are not retained
in this document. Focus restoration was also added after completing a pilot
and after authentication transitions, following the browser inspection.

## Reproduce

~~~sh
cd backend
.venv/bin/python -m pytest -q -rs
cd ../frontend
npm test
npm run lint
npm run build
npm run test:accessibility
~~~

The final command runs the optional isolated Chromium smoke script with Node
22+ and an installed Chrome (or set CHROME_BIN). It starts its own mock/offline
servers with temporary ports, browser profile and SQLite database and removes
them on exit.

## Automated browser run

The results in the first table came from an earlier inspection in an actual
Chrome tab, when the automated command could not complete. The command has
since been run on 27 December 2026, on Windows 11 with Node 22.17.0 and
headless Chrome 156.0.8078.80, against the app code at commit 100e6af.

**Result:** three runs in a row each passed all 7 checks and exited with 0. No
temporary folder or process from the runs was left behind.

| Check | What the script confirms |
|---|---|
| Keyboard bypass | Tab reaches the skip link first; Enter moves focus to the main content |
| Guided practice | Practice heading receives focus; I counts as the practice action; Tab leaves the player; exit returns to the lesson |
| Screen-reader mode and table | V makes the status a polite live region; T shows the table; Right moves the current row to 2; Chrome's accessibility tree exposes the table and its Time column header |
| Languages | Document language changes for Hindi, Kannada and English, and the table keeps a caption |
| Narrow screen and contrast | No sideways page scroll at 320 CSS px; five representative colour pairs meet 4.5:1 for text and 3:1 for focus, in light and dark |
| Teacher evidence | Teacher signs in; the evidence page opens at 0/15 and "Evidence incomplete" |
| Study consent and finish | Start stays disabled until consent is ticked; the baseline shows the table without microphone or tutor conversation; saving an answer ends the task |

The script itself had to be corrected first: how it presses Enter, one mistyped
selector after teacher sign-in, and its cleanup on Windows. The app was not
changed to make it pass.

This is an engineering check. No screen reader was running and nobody listened
to the speech or graph sounds. The study check used an invented answer under
the code L1 in a temporary database, not a real participant.

## Manual validation still required before claiming accessibility

Record pass/fail/not tested and specific observations. Run with real assistive
technology rather than judging only the visual interface or browser tree.

| Check | How to test | Status / observation |
|---|---|---|
| VoiceOver on macOS + Safari/Chrome | Navigate headings, links, form labels, table captions; enter graph player and exit | Pending |
| NVDA + Chrome/Firefox on Windows | Browse/focus modes, heading order, live message once, table navigation, shortcuts in player only | Pending |
| Screen-reader speech interaction | With app voice off, ensure updates are spoken once and no duplicate audio; verify native buttons remain operable | Pending human listening |
| App speech and graph sonification | Listen to notes, grid clicks, pause, replay, slow speed, compare rising and flat segments; with headphones, confirm the sound travels left to right and single readings are heard at their place; repeat with one earbud; confirm no overlap with announcements | Partial: on 27 December 2026 a team member heard the sound travel left to right on Bluetooth headphones, with Windows Mono audio off. Everything else pending human listening |
| Spoken start without a screen reader | Close your eyes. Press any key, then follow only what you hear: open another graph, play it, answer the question | Software checks passed on 29 December 2026 (words, focus and keys, in three languages). The same day a sighted team member used hands-free with their own voice in Hindi and Kannada and it worked; pending a blind or low-vision learner |
| Localized speech | Actual English/Hindi/Kannada voices, fallback announcements, voice availability on test devices | Pending; optional local Kannada voice not set up on development machine |
| Keyboard only end-to-end | Practice, change graph, play/step/mark, tutor/finish, return focus; no trap | Partial software checks passed; human end-to-end pending |
| Magnification | 200% browser zoom and 400%/equivalent reflow; look for clipped controls, sticky headers, long Hindi/Kannada labels | 320px reflow observed; actual zoom manual test pending |
| Contrast / forced colors | Check all rendered states (errors, focus, selected rows, chart marks, disabled controls) with low-vision tools | Representative palette tested; full audit pending |
| Touch and alternate input | Tablet/mobile, larger touch targets, switch/keyboard alternatives | Pending |
| Consent and learner usability | With proper authorization, observe real learners without providing answers | Pending |

## Blank observation record (one per device/session)

Do not record names or identifying information.

- Test date:
- Device / OS / browser versions:
- Assistive technology / version:
- Language, app voice on/off, table/sound mode:
- Participant code, if authorized (otherwise mark engineering rehearsal):
- Task attempted:
- Result: pass / barrier / not tested
- Observed behavior (objective, anonymized):
- Accommodation or workaround:
- Severity (blocker / major / minor):
- Retest result after fix:

Store real observation records privately. Report verified tests separately
from pending tests, and distinguish synthetic rehearsals from supervised real
participant evidence.
