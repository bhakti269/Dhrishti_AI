"""Test perspective correction without a model or benchmark lookup at runtime."""
from io import BytesIO
from pathlib import Path
from unittest.mock import Mock

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.coordinate_check import verify_image
from app.extractors import MockExtractor
from app.images import prepare_image
from app.perspective import rectify
from tests.test_api import SAMPLE, make_client
from tests.test_evaluation import REFS, perfect


def angled_bus():
    bus = cv2.imread(str(SAMPLE))
    h, w = bus.shape[:2]
    matrix = cv2.getPerspectiveTransform(
        np.float32([[0, 0], [w, 0], [w, h], [0, h]]),
        np.float32([[42, 15], [w-24, 54], [w-5, h-23], [6, h-12]]),
    )
    img = cv2.warpPerspective(bus, matrix, (w, h), borderValue=(255, 255, 255))
    return cv2.imencode(".png", img)[1].tobytes()


def test_already_rectangular_grid_left_unchanged():
    assert prepare_image(SAMPLE.read_bytes()).before_rectification is None


def test_ambiguous_frame_without_grid_is_not_warped():
    img = np.full((640, 900, 3), 255, np.uint8)
    cv2.polylines(img, [np.int32([[120, 55], [750, 102], [810, 560], [76, 545]])], True, (0,0,0), 4)
    assert rectify(img) is None


def test_warped_plot_recovered_without_rewriting_a_bad_proposal():
    prepared = prepare_image(angled_bus())
    assert prepared.before_rectification
    table = MockExtractor().extract(b"")[0]
    assert verify_image(prepared.png, table, []).state == "aligned"
    table.points[2].y = 1
    check = verify_image(prepared.png, table, [])
    assert check.unmatched_rows == [3] and check.extra_markers == 1
    assert table.points[2].y == 1


@pytest.mark.parametrize("key,view", [
    ("G04","02_warm_left"), ("G10","03_cool_right"),
    ("G08","04_window"), ("G06","05_overhead"),
])
def test_reference_matches_marker_positions_after_correction(key, view):
    path = Path(__file__).parents[1] / "test-data/motion-50/images" / key / f"{key}_{view}.jpg"
    prepared = prepare_image(path.read_bytes())
    assert prepared.before_rectification
    table = perfect(REFS[key])
    assert verify_image(prepared.png, table, []).state == "aligned"
    assert Image.open(BytesIO(prepared.png)).size == Image.open(BytesIO(prepared.before_rectification)).size


def test_both_views_are_cropped_teacher_only_and_deleted_together(tmp_path):
    reader = Mock(wraps=MockExtractor())
    teacher = make_client(tmp_path, reader)
    guest = TestClient(teacher.app)
    source = Image.open(BytesIO(angled_bus()))
    sheet = Image.new("RGB", (source.width * 2, source.height), "red")
    sheet.paste(source, (source.width, 0))
    buf = BytesIO()
    sheet.save(buf, "PNG")
    response = teacher.post("/graphs", files={"file": ("plot.png", buf.getvalue(), "image/png")},
                            data={"left": 50, "quality_confirmed": True, "question": "When did it stop?"})
    assert response.status_code == 201
    record = response.json()
    url = "/graphs/" + record["id"]
    assert record["perspective_corrected"] and teacher.get(url).json() == record
    assert record["image_check"]["state"] == "aligned"
    assert guest.get(url + "/image?before=true").status_code == 401
    assert guest.get(url + "/image").status_code == 401
    current = teacher.get(url + "/image").content
    before = teacher.get(url + "/image?before=true").content
    assert before != current
    assert current == prepare_image(angled_bus()).png
    assert before == prepare_image(angled_bus()).before_rectification
    reader.extract.assert_called_once_with(current)
    assert teacher.get("/lessons").json() == []
    assert teacher.delete(url, params={"revision": record["revision"]}).status_code == 204
    assert not list((tmp_path / "uploads").iterdir())
