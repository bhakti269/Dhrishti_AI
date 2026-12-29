"""All images here are isolated test fixtures, never phone evidence."""
import json
import sys

import pytest
from PIL import Image

from app.evaluation import score
from scripts import benchmark_extraction as benchmark
from scripts.audit_publications import audit
from scripts.phone_holdout import Photo, load_holdout, scaffold
from tests.test_api import SAMPLE, make_client, upload
from tests.test_evaluation import outcome, perfect


@pytest.fixture
def collection(tmp_path, monkeypatch):
    folder = tmp_path / "test-inputs"
    folder.mkdir()
    (folder / "one.png").write_bytes(SAMPLE.read_bytes())
    # Only these tests may use bundled images as a stand-in for a holdout.
    monkeypatch.setattr("scripts.phone_holdout.BACKEND", tmp_path)
    scaffold(folder)
    path = folder / "annotations.json"
    row, = json.loads(path.read_text())
    row.update(graph="T01", lighting="test", real_unseen_photo=True, manually_verified=True,
               expected_action="extract",
               x_axis=dict(label="Time", unit="min", min=0, max=10, tick_step=1, minor_tick=1),
               y_axis=dict(label="Distance", unit="km", min=0, max=4, tick_step=1, minor_tick=1),
               points=[[0,0],[2,1],[4,2],[7,2],[9,3]])
    path.write_text(json.dumps([row]))
    return folder


def test_blank_template_and_known_sample_are_refused(tmp_path):
    (tmp_path / "one.png").write_bytes(SAMPLE.read_bytes())
    scaffold(tmp_path)
    with pytest.raises(ValueError):
        load_holdout(tmp_path)
    with pytest.raises(FileExistsError):
        scaffold(tmp_path)
    path = tmp_path / "annotations.json"
    row, = json.loads(path.read_text())
    row.update(graph="T01", lighting="test", real_unseen_photo=True, manually_verified=True,
               expected_action="review")
    path.write_text(json.dumps([row]))
    with pytest.raises(ValueError, match="existing development"):
        load_holdout(tmp_path)


@pytest.mark.parametrize("bad", [
    dict(manually_verified=False), dict(real_unseen_photo=False), dict(points=[[0,0],[0,1]]),
    dict(expected_action="review"), dict(file="../outside.png"), dict(points=[[0,0],[1,100]]),
])
def test_invalid_annotations_block_scoring(collection, bad):
    row, = json.loads((collection / "annotations.json").read_text())
    with pytest.raises(ValueError):
        Photo.model_validate({**row, **bad})


def test_duplicates_and_modified_inputs_refused(collection):
    path = collection / "annotations.json"
    row, = json.loads(path.read_text())
    path.write_text(json.dumps([row, row]))
    with pytest.raises(ValueError, match="Duplicate"):
        load_holdout(collection)
    path.write_text(json.dumps([row]))
    Image.new("RGB", (300, 300)).save(collection / "one.png")
    with pytest.raises(ValueError, match="Changed image"):
        load_holdout(collection)


def test_nonzero_reference_minimum_and_stops(collection):
    row, = json.loads((collection / "annotations.json").read_text())
    row["x_axis"]["min"] = -2
    ref = Photo.model_validate(row).reference()
    assert ref["stops"] == [[4, 7]]
    table = perfect(ref)
    assert not score(ref, outcome(table))["pass"]
    table.x_axis.min = -2
    assert score(ref, outcome(table))["pass"]


def test_separate_mock_report(collection, tmp_path, monkeypatch):
    output = tmp_path / "mock"
    monkeypatch.setattr(sys, "argv", ["benchmark", "--phone-holdout", str(collection),
                                      "--views", "all", "--out", str(output)])
    assert benchmark.main() == 0
    report = json.loads((output / "report.json").read_text())
    assert report["run"]["dataset"] == "phone-holdout"
    assert report["summary"]["supported_pass"] == 1
    assert report["summary"]["verification"] == {"aligned": 1}
    assert "MOCK diagnostic" in (output / "report.md").read_text()


def test_unmeasured_until_a_matching_lesson_is_locked(collection, tmp_path):
    client = make_client(tmp_path)
    record = upload(client).json()
    assert audit(collection, tmp_path)["incorrect"] is None
    assert client.post("/graphs/" + record["id"] + "/lock",
                       json={"revision":record["revision"], "confirmed":True}).status_code == 200
    result = audit(collection, tmp_path)
    assert result["incorrect"] == 0 and result["assessed"] == 1
    path = collection / "annotations.json"
    row, = json.loads(path.read_text())
    row["points"][1][1] = 2
    path.write_text(json.dumps([row]))
    assert audit(collection, tmp_path)["incorrect"] == 1
