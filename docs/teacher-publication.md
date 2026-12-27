# Teacher protection and safe lesson publication

## Local Round 2 operation

Run `python3.13 run.py`. The launcher prints a private, randomly generated
teacher password for this run unless `DRISHTI_TEACHER_PASSWORD` (12–256 characters)
is configured in the environment or private `backend/.env`. Students do not need
a password. For manual backend startup, set the password first; otherwise all
teacher-only operations fail closed.

Open the Teacher tab, enter the password, upload and review a supported graph.
Review every reading, both axes, units, warning and the question; mock demo
readings are not extracted from the image. Save corrections, confirm the review,
then lock. Verify the lesson appears on the Student tab. Unlock to withdraw it
before correcting it again.

For a recorded pilot, the helper signs in on a second tab in the same browser,
starts the attempt from the Student page and signs out in the teacher tab before
handing the student the device. Student playback, tutor and finishing the attempt
continue without teacher authentication. Do not share the teacher password or
attempt URLs/IDs with other people.

## Trust boundaries

| Public student | Authenticated teacher |
|---|---|
| Reference-checked Motion library, valid locked lesson snapshots | Upload, list, photo and draft review |
| Grounded tutor for an available lesson revision | Re-extract, edit, lock and unlock |
| Speech; append controls, tutor turns and finish using a random attempt ID | Start recorded attempt, inspect events, mark, export, delete |

Authentication is enforced in FastAPI, not merely hidden by React. Opaque
random session tokens are hashed in process memory, expire after eight hours,
and are revoked on logout or server restart. Session cookies are HttpOnly and
SameSite=Strict; mutations reject untrusted browser origins. Five bad password
attempts within a minute trigger a temporary login throttle. Private responses
and the changing lesson catalog are marked no-store. Teacher UI checks session
status on focus and every 15 seconds.

## Publication lifecycle

```
Upload → NEEDS_REVIEW ── save + validate ──→ NEEDS_REVIEW
             │                                   │
             │    explicit confirmation          │
             └──────────────────────────────────→ LOCKED → student lesson
                                                    │
                             unlock (no open pilot) │
                                                    ▼
                                               NEEDS_REVIEW

EXTRACTION_FAILED / REVIEW_REQUIRED → retry or verified manual entry → NEEDS_REVIEW
UNSUPPORTED → upload a supported graph (never publish)
```

Each mutation requires the exact reviewed revision. The SQLite update checks
the previous state and revision atomically; conflicting tabs receive HTTP 409.
A lock requires a question, a valid table and explicit confirmation, and writes
the publication timestamp. Public uploaded lessons include a revision, not the
photo, draft, or warning metadata. Invalid or unconfirmed legacy locked rows are
excluded; unlock, verify and lock them to make them available again.

The tutor and pilot start require the selected uploaded lesson's current revision.
Pilot creation and unlock are serialized by SQLite so an open attempt cannot
switch lesson revisions. Finish the attempt or explicitly delete an abandoned
attempt before unlocking. The student catalog refreshes on tab focus and every
15 seconds outside an active attempt or practice; withdrawn or replaced selections
stop playback and reset to a built-in lesson. The API denies new tutor requests
for withdrawn lessons immediately.

## Scope and deployment limits

This is a single-teacher/local-pilot safeguard, not multi-school identity,
individual teacher accounts, or tamper-proof audit logging. Sessions and login
throttling are process-local. The launcher binds to loopback and uses HTTP.
Only `run.py --phone` opens the built frontend to the local Wi-Fi, still over
HTTP, so a teacher's phone can photograph a graph: use it on a network you
trust, such as the phone's own hotspot. The backend stays on loopback.
For network deployment use HTTPS, set `DRISHTI_TEACHER_COOKIE_SECURE=1`, configure
trusted origins, a strong secret, and an appropriate network/auth perimeter.
A previously delivered lesson cannot be erased from a learner's memory or copied
data. Retain only anonymized pilot data and never commit credentials or private
uploads. Accessibility validation and real pilot evidence are separate next tasks.
