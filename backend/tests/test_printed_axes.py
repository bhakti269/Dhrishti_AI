"""Numerical axis checks and curved paper, independent of the external data packs."""
import cv2
import numpy as np
import pytest

from app.axis_ocr import scale_status, tick_readings
from app.coordinate_check import detect_grid, verify_image
from app.perspective import _bow, rectify
from app.schemas import Axis, GraphTable, Point
from scripts.fresh_graphs import render, CASES


@pytest.fixture
def page():
    xs, ys = CASES[0]
    photo = render(0, xs, ys)
    table = GraphTable(
        title="Cycling", confidence_notes="",
        x_axis=Axis(label="Time", unit="min", min=0, max=12, tick_step=2),
        y_axis=Axis(label="Distance", unit="km", min=0, max=5, tick_step=1),
        points=[Point(x=x, y=y/2) for x, y in zip(xs, ys)])
    return photo, table


def test_ocr_flags_rescaled_numbers_even_when_markers_still_match(page):
    photo, table = page
    gray = cv2.imdecode(np.frombuffer(photo, np.uint8), 0)
    grid = detect_grid(gray)
    assert tick_readings(gray, grid, 6, False)[3] == 6
    assert scale_status(gray, grid, table.y_axis, True) == "confirmed"
    assert verify_image(photo, table, []).state == "aligned"
    table.y_axis.max *= 2
    table.y_axis.tick_step *= 2
    for point in table.points:
        point.y *= 2
    assert verify_image(photo, table, []).reason == "scale"


def test_numeric_reader_abstains_on_blank_and_sparse_labels(page):
    photo, table = page
    gray = cv2.imdecode(np.frombuffer(photo, np.uint8), 0)
    grid = detect_grid(gray)
    gray[:560, :100] = 255
    assert scale_status(gray, grid, table.y_axis, True) == "unknown"
    gray[:] = 255
    assert not tick_readings(gray, grid, 6, False)


def test_bowed_rulings_are_flattened_and_rechecked(page):
    photo, table = page
    gray = cv2.imdecode(np.frombuffer(photo, np.uint8), 0)
    y, x = np.indices(gray.shape, dtype=np.float32)
    curved = cv2.remap(gray, x, y + 12*(1-((x-600)/500)**2), cv2.INTER_CUBIC, borderValue=255)
    corrected = rectify(cv2.cvtColor(curved, cv2.COLOR_GRAY2RGB))
    assert corrected is not None
    assert verify_image(cv2.imencode(".png", corrected)[1].tobytes(), table, []).state == "aligned"


def test_disagreeing_edges_are_not_a_shared_page_bend():
    quad = np.float32([[50,50], [550,50], [550,400], [50,400]])
    x = np.arange(50, 551)
    top = np.column_stack([x, 50+12*(1-((x-300)/250)**2)])
    bottom = np.column_stack([x, np.full_like(x,400)])
    assert _bow(np.int32(np.vstack((top,bottom))), quad, 600) is None
