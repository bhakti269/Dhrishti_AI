"""Coordinate agreement, abstention and teacher-only release."""
import cv2
import numpy as np
import pytest

from app.extraction_pipeline import checked_outcome
from app.extractors import MockExtractor
from app.images import prepare_image
from app.schemas import Point
from tests.test_api import SAMPLE, make_client, upload
from tests.test_review import review_body


@pytest.fixture
def table():
    return MockExtractor().extract(b"")[0]


@pytest.fixture(scope="module")
def photo():
    return prepare_image(SAMPLE.read_bytes()).png


def test_detects_real_sample_without_using_table_for_marker_locations(table, photo):
    check = checked_outcome(table, photo, 0, "fixture").image_check
    assert check.state == "aligned"
    assert check.grid_intervals == (10, 4)
    assert len(check.markers) == 5
    table.points[2].y = 1
    table.points.reverse()
    result = checked_outcome(table, photo, 0, "fixture")
    assert not result.problems and result.decision == "review"
    assert result.image_check.state == "suspicious"
    assert result.image_check.markers == check.markers
    assert result.image_check.unmatched_rows == [3]
    assert result.image_check.extra_markers == 1
    assert result.table.points[2].y == 1


def test_omitted_marker_and_invented_reading_on_flat_section(table, photo):
    table.points.pop(3)
    evidence = checked_outcome(table, photo, 0, "fixture").image_check
    assert evidence.state == "suspicious" and evidence.extra_markers == 1
    assert not evidence.unmatched_rows
    table.points.insert(3, Point(x=5, y=2))
    assert checked_outcome(table, photo, 0, "fixture").image_check.unmatched_rows == [4]


def test_abstains_without_grid_markers_or_decodable_image(table):
    img = np.full((400, 600), 255, np.uint8)
    def reason():
        result = checked_outcome(table, cv2.imencode(".png", img)[1].tobytes(), 0, "fixture")
        assert result.decision == "review" and result.table
        return result.image_check.reason

    assert reason() == "grid"
    for x in range(50, 551, 50):
        cv2.line(img, (x, 60), (x, 340), 0 if x == 50 else 180, 2)
    for y in range(60, 341, 70):
        cv2.line(img, (50, y), (550, y), 0 if y == 340 else 180, 2)
    assert reason() == "ambiguous"
    assert checked_outcome(table, b"broken", 0, "fixture").image_check.reason == "unavailable"


def test_invalid_and_incompatible_scales(table, photo):
    table.x_axis.tick_step = 3
    assert checked_outcome(table, photo, 0, "fixture").image_check.reason == "scale"
    table.x_axis.tick_step = 0
    assert checked_outcome(table, photo, 0, "fixture").image_check.reason == "invalid"


class Misread:
    def extract(self, png):
        table, source = MockExtractor().extract(png)
        table.points[2].x = 5
        return table, source


def test_correction_must_be_saved_and_confirmed(tmp_path):
    client = make_client(tmp_path, Misread())
    record = upload(client).json()
    url = "/graphs/" + record["id"]
    assert record["status"] == "REVIEW_REQUIRED"
    assert client.get(url).json()["image_check"]["unmatched_rows"] == [3]
    assert client.post(url + "/lock", json={"revision": record["revision"], "confirmed": True}).status_code == 409
    record["table"]["points"][2]["x"] = 4
    saved = client.put(url, json=review_body(record)).json()
    assert saved["image_check"]["state"] == "aligned"
    assert client.get(url).json() == saved
    assert client.get("/lessons").json() == []
    lock = {"revision": saved["revision"], "confirmed": False}
    assert client.post(url + "/lock", json=lock).status_code == 400
    lock["confirmed"] = True
    assert client.post(url + "/lock", json=lock).status_code == 200
    assert "image_check" not in client.get("/lessons").json()[0]


def test_lock_rechecks_photo_and_blocks_missing_or_changed_evidence(tmp_path):
    client = make_client(tmp_path)
    record = upload(client).json()
    url = "/graphs/" + record["id"]
    path = tmp_path / "uploads" / (record["id"] + ".png")
    lock = {"revision": record["revision"], "confirmed": True}
    path.write_bytes(cv2.imencode(".png", np.full((400, 600), 255, np.uint8))[1].tobytes())
    assert client.post(url + "/lock", json=lock).status_code == 409
    path.unlink()
    assert client.post(url + "/lock", json=lock).status_code == 409
    assert client.get("/lessons").json() == []


def test_grid_reconstruction_only_refines_machine_draft(table, photo):
    from app.extraction_pipeline import read_graph
    from unittest.mock import Mock
    table.points[2].y = 1.82
    reader = Mock()
    reader.extract.return_value = (table, "fake")
    outcome = read_graph(reader, photo, 0, "fake")
    assert outcome.decision == "extract" and outcome.table.points[2].y == 2
    assert outcome.original_table.points[2].y == table.points[2].y == 1.82
    assert "1.82" in outcome.table.confidence_notes
    assert any(w.point == 3 and "1.82" in w.message for w in outcome.warnings)
    assert checked_outcome(table, photo, 0, "teacher").decision == "review"
    table.points[2].y = 1
    assert read_graph(reader, photo, 0, "fake").decision == "review"
    table.points.pop()
    assert read_graph(reader, photo, 0, "fake").decision == "review"


def test_unlabelled_axis_blocks_even_perfect_table(table, photo):
    check = checked_outcome(table, photo, 0, "fixture").image_check
    gray = cv2.imdecode(np.frombuffer(photo, np.uint8), 0)
    gray[:, :check.bounds[0]-12] = 255
    missing = cv2.imencode(".png", gray)[1].tobytes()
    assert checked_outcome(table, missing, 0, "fixture").decision == "review"


def test_caption_rule_and_faint_subdivisions():
    from app.coordinate_check import _rulings
    gray = np.full((300, 550), 245, np.uint8)
    gray[:, 13:15] = 15
    for x in range(80, 481, 20):
        gray[35:265, x] = 220 if x % 80 else 40
    assert _rulings(gray) == list(range(80, 481, 20))


def test_dense_grid_reconstructs_local_coordinates_and_rejects_full_step(table):
    from app.coordinate_check import reconstruct
    from app.schemas import ImageCheck
    # Local strokes can drift by a pixel from a line fitted between thick axes.
    xs = [10, 21, 32, 43, 54, 65, 76, 87, 98, 109, 120]
    ys = [15, 26, 36, 45, 55]
    markers = [(10, 55), (32, 45), (54, 36), (87, 36), (109, 26)]
    check = ImageCheck(state="suspicious", reason="markers", markers=markers)
    table.points[2].y = 1.75
    assert reconstruct(table, check, (xs, ys)).points[2].y == 2
    table.points[2].y = 1
    assert reconstruct(table, check, (xs, ys)) is None
    table.points[2].y = 1.75
    check.markers[2] = (54, 39)
    assert reconstruct(table, check, (xs, ys)) is None
