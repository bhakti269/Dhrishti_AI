# Voice reliability

After the normal frontend and backend setup, run from the repository root.

```sh
backend/.venv/bin/python scripts/benchmark_voice.py
```

Open the printed report.html path and expand a group to inspect each expected and observed action. The adjacent results.json includes the UTC time, phrase file hash, targets and outcomes. Each run gets a separate directory under backend/.runtime/benchmarks. Add `--check` to exit with status 1 after writing the report if any measured group misses its goal.

## Development results

| Check | [First run](voice-baseline.csv) | After fixes | Goal |
| --- | ---: | ---: | ---: |
| Single commands | 32/40 | 32/40 | ≥95% |
| Pause without extra actions | 12/15 | 15/15 | ≥98% |
| Ordered sequences | 10/12 | 10/12 | ≥90% |
| Background phrases ignored | 19/20 | 20/20 | 20/20 |
| Simulated narration ignored | 13/13 | 13/13 | 13/13 |
| Offline tutor readings | Unmeasured | 48/50 | 100% |

These are development cases used to find and fix bugs. The original pause failures P06, P07 and P09 also sent an unwanted tutor request. S07 changed lessons after “Somebody said next lesson” while waiting for a wake phrase. We narrowed recognition of misheard names and extended pause handling. With only 20 background phrases, a single unintended action is 5%, so the under-2% goal requires zero failures here. This sample cannot establish the real-world rate.

## What the tests cover

- The [100 phrases](../frontend/scripts/voice-cases.tsv) include English, Hindi and Kannada. A fresh student app runs in jsdom for each case. Speech recognition receives a final transcript. Speech synthesis, playback, lesson fetching and tutor responses are simulated. The runner compares the exact order of monitored effects, including playback, spoken navigation, lesson changes and tutor calls. A tutor call alone does not satisfy a requested control.
- Pause trials begin with active playback. Background trials wait for a wake phrase. Echo trials inject the narration text while simulated speech is active. These checks cannot measure room echo, microphone quality, partial transcripts or interruption latency.
- A separate offline FastAPI test asks for the distance at every catalog point in English. A pass requires the correct time, distance and units, a reading response and no grading or hint escalation. The Feroz reading at five minutes and runner reading at ten seconds were withheld. Both times occur in teacher questions. Check protection of assessed answers before changing that behavior.
- No Gemini calls or learner sessions are included. Independent completion remains unmeasured. Evaluate the 90% goal separately with consented learners, documenting assistance and the number of attempts.

## Optional recorded speech

With local Whisper installed, place consented recordings outside the repository in one directory. Use the case ID as filename, for example P01.wav. Speak the matching phrase in its listed language. Use one file per case per run and separate directories for different speakers or conditions.

```sh
backend/.venv/bin/python scripts/benchmark_voice.py --clips /path/to/recordings
```

Only matching IDs and supported audio extensions enter the clip groups. Check the reported counts. The runner uses local transcription, then replays the result through the same app harness. A transcription exception fails the case. Silence can satisfy an ignore case, so verify recordings before scoring. Transcription time includes any initial model load. Reports contain the scripted prompts and observed actions. Temporary transcripts are removed when the run finishes. Original recordings remain in your directory.
