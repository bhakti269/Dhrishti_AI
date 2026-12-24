# Drishti AI frontend

The student's sound player (React + Vite). See the main [README](../README.md) for what it does and the keyboard controls.

```powershell
npm install
npm run dev    # start the app at http://localhost:5173
npm test       # run the unit tests
npm run build  # build for production into dist/
```

Code map:

- `src/data/graphs.js`: the verified graph tables (typed in by hand until Phase 2).
- `src/lib/sonify.js`: value-to-pitch mapping, validation, segment detection. Deterministic, unit tested.
- `src/lib/audioEngine.js`: plays notes and tick clicks with the Web Audio API.
- `src/lib/speech.js`: text-to-speech with the browser's voices, Hindi with an English fallback.
- `src/lib/words.js`: everything the student page says, in English, Hindi and Kannada.
- `src/components/GraphPicture.jsx`: the high-contrast picture for low-vision students.
