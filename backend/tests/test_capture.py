import io
from unittest.mock import Mock

import pytest
from PIL import Image, ImageDraw, ImageFilter
from fastapi.testclient import TestClient

from app.capture import assess
from app.images import capture_image
from app.extractors import MockExtractor
from tests.test_api import SAMPLE, make_client


def photo(im):
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return {"file": ("photo.png", buf.getvalue(), "image/png")}


def test_perspective_not_rotation():
    image = Image.new("RGB", (900, 700), "white")
    draw = ImageDraw.Draw(image)
    for i in range(11):
        draw.line([(200+50*i, 70), (50+80*i, 630)], fill="black", width=3)
        draw.line([(200-15*i, 70+56*i), (700+15*i, 70+56*i)], fill="black", width=3)
    assert "perspective" in assess(image).issues
    assert "perspective" not in assess(Image.open(SAMPLE).rotate(5, fillcolor="white")).issues


def test_retake_before_storage_or_extraction(tmp_path):
    reader = Mock(wraps=MockExtractor())
    teacher = make_client(tmp_path, reader)
    guest = TestClient(teacher.app)
    assert guest.post("/graphs/quality", files=photo(Image.open(SAMPLE))).status_code == 401
    for image in (Image.new("RGB", (800, 600), "white"),
                  Image.open(SAMPLE).filter(ImageFilter.GaussianBlur(8))):
        assert teacher.post("/graphs/quality", files=photo(image)).json()["decision"] == "retake"
        assert teacher.post("/graphs", files=photo(image), data={"quality_confirmed": True}).status_code == 422
    assert teacher.get("/graphs").json() == []
    assert not list((tmp_path / "uploads").iterdir())
    reader.extract.assert_not_called()


def test_borderline_needs_confirmation(tmp_path):
    reader = Mock(wraps=MockExtractor())
    teacher = make_client(tmp_path, reader)
    image = Image.open(SAMPLE).convert("L").point(lambda p: 180 + p // 5)
    result = teacher.post("/graphs/quality", files=photo(image)).json()
    assert result["decision"] == "check" and "contrast" in result["issues"]
    assert teacher.post("/graphs", files=photo(image)).status_code == 422
    reader.extract.assert_not_called()
    assert teacher.post("/graphs", files=photo(image), data={"quality_confirmed": True}).status_code == 201
    reader.extract.assert_called_once()


def test_crop_precedes_quality_and_extraction(tmp_path):
    teacher = make_client(tmp_path)
    graph = Image.open(SAMPLE)
    image = Image.new("RGB", (graph.width*2, graph.height), "white")
    image.paste(graph, (graph.width, 0))
    assert teacher.post("/graphs/quality", files=photo(image), data={"right": 50}).json()["decision"] == "retake"
    assert teacher.post("/graphs/quality", files=photo(image), data={"left": 50}).json()["decision"] == "ready"
    record = teacher.post("/graphs", files=photo(image), data={"left": 50}).json()
    saved = teacher.get(f"/graphs/{record['id']}/image")
    assert Image.open(io.BytesIO(saved.content)).size == graph.size


@pytest.mark.parametrize("box", [(-1, 0, 90, 90), (5, 10, 5, 80), (0, 90, 100, 10)])
def test_invalid_crop(box):
    with pytest.raises(ValueError, match="Invalid crop"):
        capture_image(SAMPLE.read_bytes(), box)
