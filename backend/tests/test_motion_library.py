"""Motion lesson release checks: exact source values, safe tables and full learner flow."""

import json
import math
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.analysis import allowed_numbers, foreign_numbers, segments
from app.config import Settings
from app.main import create_app
from app.samples import CATALOG_PATH, SAMPLE_LESSONS
from app.schemas import GraphTable
from app.validation import validate_table

REFERENCE_PATH = Path(__file__).resolve().parents[1] / "test-data" / "motion-50" / "reference.json"
REFERENCE_IDS = {
    "motion-train": "G04",
    "motion-feroz": "G05",
    "motion-sania": "G06",
    "motion-town-bus": "G08",
    "motion-runner": "G09",
    "motion-object": "G10",
}


@pytest.fixture
def client(tmp_path):
    return TestClient(create_app(Settings(data_dir=tmp_path)))


def test_library_contains_ten_distinct_locked_lessons():
    raw = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    assert len(raw) == len(SAMPLE_LESSONS) == 10
    assert len({tuple((p.x, p.y) for p in lesson.points) for lesson in SAMPLE_LESSONS.values()}) == 10
    for lesson in SAMPLE_LESSONS.values():
        assert lesson.status == "LOCKED"
        for text in (lesson.title, lesson.question, lesson.x_axis.label, lesson.y_axis.label):
            assert text.en.strip() and text.hi.strip() and text.kn.strip()
            assert any("\u0900" <= char <= "\u097f" for char in text.hi)
            assert any("\u0c80" <= char <= "\u0cff" for char in text.kn)
        table = GraphTable(
            title=lesson.title.en,
            x_axis={**lesson.x_axis.model_dump(), "label": lesson.x_axis.label.en},
            y_axis={**lesson.y_axis.model_dump(), "label": lesson.y_axis.label.en},
            points=lesson.points,
            confidence_notes="",
        )
        assert not validate_table(table)[0], lesson.id
        assert lesson.x_axis.unit in {"minutes", "seconds"}
        assert lesson.y_axis.unit in {"km", "m"}
        assert all(math.isfinite(p.x) and math.isfinite(p.y) for p in lesson.points)
        assert all(segment.rate >= 0 for segment in segments(lesson.points))


def test_dataset_lessons_match_reference_coordinates_bounds_and_stops():
    refs = {ref["id"]: ref for ref in json.loads(REFERENCE_PATH.read_text(encoding="utf-8"))}
    assert set(REFERENCE_IDS.values()) == {ref["id"] for ref in refs.values() if ref["expected_action"] == "extract"}
    for lesson_id, ref_id in REFERENCE_IDS.items():
        lesson, reference = SAMPLE_LESSONS[lesson_id], refs[ref_id]
        assert len(reference["series"]) == 1
        assert [[p.x, p.y] for p in lesson.points] == next(iter(reference["series"].values()))
        assert lesson.x_axis.unit == {"min": "minutes", "s": "seconds"}[reference["x_unit"]]
        assert lesson.y_axis.unit == reference["y_unit"]
        axes = reference["axes"]
        assert (lesson.x_axis.min, lesson.x_axis.max, lesson.x_axis.tick_step) == (0, axes["x_max"], axes["x_major_tick"])
        assert (lesson.y_axis.min, lesson.y_axis.max, lesson.y_axis.tick_step) == (0, axes["y_max"], axes["y_major_tick"])
        stops = [[s.from_x, s.to_x] for s in segments(lesson.points) if s.kind == "flat"]
        assert stops == reference["stops"]


def test_public_catalog_is_separate_from_teacher_published_graphs(client):
    response = client.get("/lessons/library")
    assert response.status_code == 200
    assert response.json() == json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    assert client.get("/lessons").json() == []


def test_local_onboarding_cannot_be_used_as_a_tutor_or_assessed_lesson(client):
    assert client.post("/tutor/turn", json={"lesson_id": "local-practice", "lang": "en"}).status_code == 404
    assert client.post("/attempts", json={
        "learner": "L1", "lesson_id": "local-practice", "condition": "drishti",
        "coaching": True, "lang": "en",
    }).status_code == 404
    assert client.get("/attempts").json() == []


@pytest.mark.parametrize("lesson_id", SAMPLE_LESSONS)
@pytest.mark.parametrize("lang", ["en", "hi", "kn"])
def test_every_lesson_supports_four_offline_hints(client, lesson_id, lang):
    lesson = SAMPLE_LESSONS[lesson_id]
    for level in range(4):
        response = client.post("/tutor/turn", json={"lesson_id": lesson_id, "level": level, "lang": lang})
        assert response.status_code == 200
        reply = response.json()
        assert reply["level"] == level + 1
        assert reply["reply"].strip()
        assert not foreign_numbers(reply["reply"], allowed_numbers(lesson))
        if level < 2:
            assert not foreign_numbers(reply["reply"], {1, 2})
        if lang != "en":
            lo, hi = ("\u0900", "\u097f") if lang == "hi" else ("\u0c80", "\u0cff")
            assert any(lo <= char <= hi for char in reply["reply"])


@pytest.mark.parametrize("lesson_id", SAMPLE_LESSONS)
def test_every_lesson_can_be_used_for_both_pilot_conditions(client, lesson_id):
    for condition in ("drishti", "table"):
        response = client.post("/attempts", json={
            "learner": "L1", "lesson_id": lesson_id, "condition": condition,
            "coaching": condition == "drishti", "lang": "en",
        })
        assert response.status_code == 201
        attempt = response.json()
        assert attempt["lesson_id"] == lesson_id
        done = client.post(f"/attempts/{attempt['id']}/finish", json={"final_answer": "Practice answer"})
        assert done.status_code == 200
        assert done.json()["ended_at"]
