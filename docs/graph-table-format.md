# The verified graph table

Every part of Drishti AI reads the same table: the sound player now, and the AI tutor later.
In Phase 2 the vision-language model will produce this format, and the teacher confirms it before students can open it.

```json
{
  "id": "bus-stop",
  "title": "Distance-time graph of a bus",
  "x_axis": { "label": "Time", "unit": "minutes", "min": 0, "max": 10, "tick_step": 1 },
  "y_axis": { "label": "Distance", "unit": "km", "min": 0, "max": 4, "tick_step": 1 },
  "points": [
    { "x": 0, "y": 0 }, { "x": 2, "y": 1 }, { "x": 4, "y": 2 },
    { "x": 7, "y": 2 }, { "x": 9, "y": 3 }
  ],
  "status": "LOCKED"
}
```

How the backend's table becomes the sound player's format:

- The backend stores `label` and `title` as the text printed on the graph, plus the Hindi and Kannada
  text the teacher types on the review screen. `GET /lessons` joins them into `{ "en": ..., "hi": ..., "kn": ... }`;
  empty Hindi or Kannada falls back to English.
- `GET /lessons` returns locked graphs only, without `confidence_notes`, warnings or the photo.

Rules the code checks:

- `x` values strictly increase.
- Every point lies inside the axis `min` and `max`.
- Both axes have a label and a unit.
- `tick_step` is positive.
