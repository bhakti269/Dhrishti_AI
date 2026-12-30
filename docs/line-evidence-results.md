# Checking the line, not only the dots (30 December 2026)

After the [Motion-200 first run](motion-200-first-run.md) the photo check was extended in `backend/app/coordinate_check.py`:

- **The line between the dots must be visible.** Clear dots with no line are refused as a scatter plot.
- **Hollow dots** are found like solid ones.
- **Lines without dots** are accepted only when the drawn line follows every proposed reading, bends at each inner one, and is the only line.
- **Grids with only level lines** use the tick marks on the bottom axis.

Anything uncertain still goes to the teacher.

## Results with live Gemini

All images are new, computer-made and drawn by `scripts/motion200.py` with other random seeds. Before and after were scored on the same Gemini readings.

| | Set A, before | Set A, after | Set B, before | Set B, after |
|---|---:|---:|---:|---:|
| Photos | 200 | 200 | 135 | 135 |
| Fully correct | 116 | 146 | 84 | 106 |
| Suitable graphs accepted | 81/160 | 108/160 | 58/106 | 77/106 |
| Of those, every reading correct | 80 | 107 | 58 | 77 |
| Unsuitable graphs accepted | 3/40 | 0/40 | 3/29 | 0/29 |

- **Set A (seed 730219)** first gave 150 with two wrong tables accepted in graphs without dots. We looked at them and made the rule stricter, so 146 is not a fully unseen score. One accepted table has 5.6 instead of 5.5; the old version accepted it too.
- **Set B (seed 518843)** was scored before any change was made from it. The daily Gemini limit stopped it after 135 of 200 photos, so it is a partial run.

## Deliberately wrong tables

With exact tables and one point moved, left out or added (plus one doubled y-axis per graph), about 7,400 wrong tables were tried on sets A and B. None with a wrong point was accepted. An earlier version let three through in two graphs of set B, where the top frame hid the flat end of a line without dots. That was fixed with one stricter rule, and the scores above did not change.

A doubled y-axis was accepted for 96 graphs. The old check has the same weakness: the grid fits both scales, so only the printed numbers can show the mistake. The teacher must compare the axis numbers with the photo.

## Still weak

Curved pages, grids with only level lines, and lines without dots often go to the teacher. The frozen Motion-200 images were not on this computer, so that suite has not been repeated. Real camera photos are not tested yet.
