"""Evidence for hollow dots, unmarked lines and open grids, with wrong tables as controls."""
import cv2
import numpy as np
import pytest

from app import coordinate_check as check
from app.schemas import Axis, GraphTable, Point

POINTS = [(0, 0), (2, 2), (5, 2), (7, 5), (10, 6)]
LEFT, TOP, STEP = 100, 60, 60  # ten columns and six rows of 60 px


def table(points=POINTS):
    axis = lambda label, unit, top: Axis(label=label, unit=unit, min=0, max=top, tick_step=1)
    return GraphTable(title="Trip", x_axis=axis("Time", "s", 10), y_axis=axis("Distance", "m", 6),
                      points=[Point(x=x, y=y) for x, y in points], confidence_notes="")


def place(x, y):
    return round(LEFT + STEP*x), round(TOP + STEP*(6-y))


def draw(dots="solid", joined=True, columns=True, second=None):
    img = np.full((520, 800), 255, np.uint8)
    for x in range(11):
        if columns:
            cv2.line(img, place(x, 0), place(x, 6), 185, 1)
        cv2.line(img, place(x, 0), (place(x, 0)[0], place(x, 0)[1]+7), 0, 2)
    for y in range(7):
        cv2.line(img, place(0, y), place(10, y), 185, 1)
    cv2.line(img, place(0, 0), place(10, 0), 0, 2)
    cv2.line(img, place(0, 0), place(0, 6), 0, 2)
    for line in ([POINTS] if joined else []) + ([second] if second else []):
        for a, b in zip(line, line[1:]):
            cv2.line(img, place(*a), place(*b), 0, 3, cv2.LINE_AA)
    for p in POINTS if dots else []:
        cv2.circle(img, place(*p), 7, 0 if dots == "solid" else 255, -1, cv2.LINE_AA)
        cv2.circle(img, place(*p), 7, 0, 2, cv2.LINE_AA)
    return img


@pytest.fixture(autouse=True)
def printed_labels(monkeypatch):
    # These drawings have no printed numbers; other tests cover the labels.
    monkeypatch.setattr(check, "_label_support", lambda *_: True)
    monkeypatch.setattr(check, "scale_status", lambda *_: "unknown")


def verify(img, points=POINTS):
    return check._verify(img, table(points), check.detect_grid(img, ticks=True))


WRONG = {
    "moved up": [(0, 0), (2, 3), (5, 2), (7, 5), (10, 6)],
    "moved right": [(0, 0), (2, 2), (6, 2), (7, 5), (10, 6)],
    "left out": [(0, 0), (2, 2), (7, 5), (10, 6)],
    "end left out": [(0, 0), (2, 2), (5, 2), (7, 5)],
    "start left out": [(2, 2), (5, 2), (7, 5), (10, 6)],
    "invented": [(0, 0), (2, 2), (3, 2), (5, 2), (7, 5), (10, 6)],
}


@pytest.mark.parametrize("style", [{}, {"dots": "hollow"}, {"dots": None}, {"columns": False},
                                   {"dots": "hollow", "columns": False}],
                         ids=["solid", "hollow", "unmarked", "level grid", "hollow level grid"])
def test_accepts_only_the_right_readings(style):
    img = draw(**style)
    assert verify(img).state == "aligned"
    for name, points in WRONG.items():
        assert verify(img, points).state != "aligned", name


@pytest.mark.parametrize("dots", ["solid", "hollow"])
def test_dots_without_a_line_are_a_scatter_plot(dots):
    result = verify(draw(dots, joined=False))
    assert (result.state, result.reason) == ("unverified", "unjoined")
    # Dots that do not match the readings prove nothing, so a teacher must look.
    assert verify(draw(dots, joined=False), WRONG["moved up"]).reason == "ambiguous"


def test_one_missing_stroke_needs_a_teacher():
    img = draw()
    (ax, ay), (bx, by) = place(5, 2), place(7, 5)
    cv2.line(img, (ax+15, ay-22), (bx-15, by+22), 255, 9)
    assert (verify(img).state, verify(img).reason) == ("unverified", "ambiguous")


def test_a_second_unmarked_line_needs_a_teacher():
    img = draw(None, second=[(0, 5), (4, 3.5), (10, 1.5)])
    assert (verify(img).state, verify(img).reason) == ("unverified", "ambiguous")


def test_a_curve_is_not_read_as_corners():
    curve = [(x, .06*x*x) for x in np.linspace(0, 10, 60)]
    img = draw(None, joined=False, second=curve)
    corners = [(x, .06*x*x) for x in (0, 2.5, 5, 7.5, 10)]
    assert verify(img, corners).state == "unverified"


def test_ticks_are_used_only_when_asked():
    img = draw(columns=False)
    assert check.detect_grid(img) is None
    xs, ys = check.detect_grid(img, ticks=True)
    assert len(xs) == 11 and len(ys) == 7


def test_a_slight_bend_must_not_be_left_out():
    line = [(0, 0), (4, 2), (7, 4), (10, 4)]
    img = draw(None, joined=False, second=line)
    assert verify(img, line).state == "aligned"
    assert verify(img, [(0, 0), (7, 4), (10, 4)]).state == "unverified"


def test_a_flat_start_hidden_by_the_axis_needs_a_teacher():
    line = [(0, 0), (3, 0), (5, 2), (7, 2), (10, 5)]
    img = draw(None, joined=False, second=line)
    assert verify(img, line[1:]).state == "unverified"


def test_a_flat_end_hidden_by_the_top_frame_needs_a_teacher():
    line = [(0, 0), (2, 3), (5, 4), (7, 6), (10, 6)]
    img = draw(None, joined=False, second=line)
    cv2.line(img, place(0, 6), place(10, 6), 0, 2)
    assert verify(img, line).state == "aligned"
    assert verify(img, line[:-1]).state == "unverified"
