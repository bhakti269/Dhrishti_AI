"""Predeclared five-participant GHCI pilot protocol (no participant data)."""

from typing import Literal

from pydantic import BaseModel

Source = Literal["rehearsal", "participant"]
Stage = Literal["free", "baseline", "assisted", "transfer"]
COHORT = ("L1", "L2", "L3", "L4", "L5")
PROTOCOL = "motion-stop-v1"


class StudyTask(BaseModel):
    stage: Stage
    lesson_id: str
    condition: Literal["table", "drishti"]
    coaching: bool


def tasks_for(learner: str) -> tuple[StudyTask, ...]:
    """Counterbalance condition order. Transfer is a third, unseen stop graph."""
    learner = learner.strip().upper()
    if learner not in COHORT:
        raise ValueError("Participant codes must be L1 to L5.")
    odd = int(learner[1:]) % 2 == 1
    first = StudyTask(stage="baseline" if odd else "assisted", lesson_id="bus-a",
                      condition="table" if odd else "drishti", coaching=not odd)
    second = StudyTask(stage="assisted" if odd else "baseline", lesson_id="motion-town-bus",
                       condition="drishti" if odd else "table", coaching=odd)
    return (first, second, StudyTask(stage="transfer", lesson_id="motion-delivery-cycle",
                                    condition="drishti", coaching=False))


class StudyPlan(BaseModel):
    learner: str
    tasks: list[StudyTask]
    completed: int
    next_task: StudyTask | None
    active: bool


def plan_for(learner: str, attempts: list) -> StudyPlan:
    code = learner.strip().upper()
    tasks = tasks_for(code)
    rows = [a for a in attempts if a.source == "participant" and a.learner == code]
    finished = sum(bool(a.ended_at) for a in rows)
    active = any(not a.ended_at for a in rows)
    return StudyPlan(learner=code, tasks=list(tasks), completed=finished,
                     next_task=tasks[finished] if not active and finished < len(tasks) else None,
                     active=active)
