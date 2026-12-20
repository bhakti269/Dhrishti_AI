"""The Gemini extractor's fallback rules, tested without calling Google."""

import httpx
import httpx2
import pytest
from google.genai import errors

from app.extractors import ExtractionError, GeminiExtractor, MockExtractor

TABLE = MockExtractor().extract(b"")[0]


def api_error(code: int) -> errors.APIError:
    return errors.APIError(code, {"error": {"code": code, "message": "test", "status": "TEST"}})


def extractor_with(answers: dict) -> tuple[GeminiExtractor, list]:
    """A Gemini extractor whose models answer from `answers` (an exception or a table)."""
    reader = GeminiExtractor("not-a-real-key", "main-model", "fallback-model")
    calls = []

    def fake_ask(model, png):
        calls.append(model)
        answer = answers[model]
        if isinstance(answer, Exception):
            raise answer
        return answer

    reader._ask = fake_ask
    return reader, calls


@pytest.mark.parametrize("code", [429, 500, 502, 503, 504])
def test_busy_or_limited_model_falls_back(code):
    reader, calls = extractor_with({"main-model": api_error(code), "fallback-model": TABLE})
    table, used = reader.extract(b"png")
    assert used == "fallback-model"
    assert table == TABLE
    assert calls == ["main-model", "fallback-model"]


def test_bad_request_stops_at_once():
    reader, calls = extractor_with({"main-model": api_error(400), "fallback-model": TABLE})
    with pytest.raises(ExtractionError, match="HTTP 400"):
        reader.extract(b"png")
    assert calls == ["main-model"]


def test_both_models_busy_gives_a_clear_error():
    reader, calls = extractor_with({"main-model": api_error(503), "fallback-model": api_error(503)})
    with pytest.raises(ExtractionError, match="fallback-model refused the request \\(HTTP 503\\)"):
        reader.extract(b"png")
    assert calls == ["main-model", "fallback-model"]


def test_unreadable_answer_is_retried_once():
    reader, calls = extractor_with({"main-model": ValueError("bad json"), "fallback-model": TABLE})
    _, used = reader.extract(b"png")
    assert calls == ["main-model", "main-model", "fallback-model"]
    assert used == "fallback-model"


@pytest.mark.parametrize("timeout", [httpx2.ReadTimeout("slow"), httpx.ReadTimeout("slow")])
def test_slow_model_falls_back(timeout):
    # httpx2 is what google-genai really raises; a real upload hit httpx2.ReadTimeout.
    reader, calls = extractor_with({"main-model": timeout, "fallback-model": TABLE})
    _, used = reader.extract(b"png")
    assert used == "fallback-model"
    assert calls == ["main-model", "fallback-model"]


@pytest.mark.parametrize("down", [httpx2.ConnectError("down"), httpx.ConnectError("down")])
def test_no_internet_gives_a_clear_error(down):
    reader, calls = extractor_with({"main-model": down, "fallback-model": TABLE})
    with pytest.raises(ExtractionError, match="Could not reach Gemini"):
        reader.extract(b"png")
    assert calls == ["main-model"]


def test_sdk_retries_are_off_and_a_timeout_is_set():
    reader = GeminiExtractor("not-a-real-key", "main-model")
    options = reader.client._api_client._http_options
    assert options.timeout == 40_000
    assert options.retry_options.attempts == 1
