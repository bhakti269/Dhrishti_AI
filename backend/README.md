# Backend (Phase 2, not built yet)

Planned: Python + FastAPI + SQLite.

- `POST /graphs`: the teacher uploads a graph photo.
- The backend sends it to a vision-language model and receives the graph as JSON (axes, units, points).
- Validation code checks the values before the teacher reviews them.
- `PUT /graphs/{id}/confirm`: the teacher locks the table for the class.
- `GET /graphs/{id}/table`: the student's player loads the locked table.

API keys will live only in a local `.env` file, which git ignores.
