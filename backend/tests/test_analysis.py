import re
from pathlib import Path

from app.analysis import (
    allowed_numbers,
    contrast_available,
    contrast_version,
    facts,
    foreign_numbers,
    numbers_in,
    segments,
)
from app.samples import SAMPLE_LESSONS
from app.schemas import Point

BUS_A = SAMPLE_LESSONS["bus-a"]
BUS_B = SAMPLE_LESSONS["bus-b"]


def pts(*pairs):
    return [Point(x=x, y=y) for x, y in pairs]


def test_segments_of_bus_a():
    kinds = [(s.from_x, s.to_x, s.kind) for s in segments(BUS_A.points)]
    assert kinds == [(0, 2, "rising"), (2, 4, "rising"), (4, 7, "flat"), (7, 9, "rising")]


def test_facts_describe_the_stop_with_exact_values():
    text = facts(BUS_A)
    assert "From 4 to 7 minutes: distance stays at 2 km (flat: steady note)." in text
    assert "rate 0.5 km per minute" in text
    assert "steady-speed version to compare is available" in text


def test_contrast_only_where_it_makes_sense():
    assert contrast_available(BUS_A.points)
    assert not contrast_available(BUS_B.points)  # already steady
    assert not contrast_available(pts((0, 0), (10, 400), (30, 400), (40, 0)))  # goes back home
    assert not contrast_available(pts((0, 0), (5, 3)))  # one straight piece


def test_contrast_version_keeps_start_and_end():
    steady = contrast_version(BUS_A.points)
    assert [p.x for p in steady] == [0, 2, 4, 7, 9]
    assert steady[0].y == 0 and steady[-1].y == 3
    assert steady[2].y == round(4 / 3, 6)


def test_numbers_in_english_and_hindi_digits():
    assert numbers_in("from 4 to 7 minutes, 2.5 km") == [4, 7, 2.5]
    assert numbers_in("४ से ७ मिनट") == [4, 7]
    assert numbers_in("readings 4,7") == [4, 7]


def test_foreign_numbers_catch_invented_values():
    allowed = allowed_numbers(BUS_A)
    assert foreign_numbers("Between 4 and 7 minutes the distance stays at 2 km.", allowed) == []
    assert foreign_numbers("The speed is 0.5 km per minute.", allowed) == []
    assert foreign_numbers("It stopped for 3 minutes.", allowed) == []  # 7 - 4, worked out by code
    assert foreign_numbers("The bus stopped at 5 minutes.", allowed) == [5]
    assert foreign_numbers("It went 2.7 km.", allowed) == [2.7]


def test_samples_match_the_frontend():
    # The same two tables live in frontend/src/data/graphs.js for offline use.
    js = (Path(__file__).resolve().parents[2] / "frontend" / "src" / "data" / "graphs.js").read_text(encoding="utf-8")
    for lesson_id, lesson in SAMPLE_LESSONS.items():
        block = js[js.index(f"id: '{lesson_id}'") :]
        block = block[: block.index("status:")]
        js_points = [(float(x), float(y)) for x, y in re.findall(r"\{ x: ([\d.]+), y: ([\d.]+) \}", block)]
        assert js_points == [(p.x, p.y) for p in lesson.points]
        assert lesson.question.en in block and lesson.title.hi in block


def test_steady_version_counts_as_steady():
    assert not contrast_available(contrast_version(BUS_A.points))
