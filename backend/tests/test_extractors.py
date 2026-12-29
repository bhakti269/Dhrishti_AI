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


def test_both_models_busy_gives_a_clear_error(monkeypatch):
    waits = []
    monkeypatch.setattr("app.extractors.time.sleep", waits.append)
    reader, calls = extractor_with({"main-model": api_error(503), "fallback-model": api_error(503)})
    with pytest.raises(ExtractionError, match="fallback-model refused the request \\(HTTP 503\\)"):
        reader.extract(b"png")
    assert calls == ["main-model", "fallback-model"] * 2
    assert len(waits) == 2 and 1 <= waits[0] <= 1.5 and 2 <= waits[1] <= 2.5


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


@pytest.mark.parametrize("kind,action,exception", [
    ("curve", "extract", "UnsupportedGraph"),
    ("multiple_lines", "reject", "UnsupportedGraph"),
    ("unsupported_axis", "reject", "UnsupportedGraph"),
    ("not_line_graph", "reject", "UnsupportedGraph"),
    ("uncertain", "extract", "UncertainGraph"),
    ("single_line", "review", "UncertainGraph"),
])
def test_classification_discards_even_contradictory_table(monkeypatch, kind, action, exception):
    from types import SimpleNamespace
    from app.extractors import ReadingResponse
    reader = GeminiExtractor("not-a-real-key", "main-model", "fallback-model")
    calls = []
    def reply(**kwargs):
        calls.append(kwargs["model"])
        return SimpleNamespace(parsed=ReadingResponse(kind=kind, action=action, table=TABLE, reason="test"))
    monkeypatch.setattr(reader.client.models, "generate_content", reply)
    with pytest.raises(ExtractionError) as caught:
        reader.extract(b"png")
    assert type(caught.value).__name__ == exception
    assert caught.value.model == "main-model"
    assert calls == ["main-model"]


def test_structured_success_json_fallback(monkeypatch):
    from types import SimpleNamespace
    from app.extractors import ReadingResponse
    reader = GeminiExtractor("not-a-real-key", "main-model")
    answer = ReadingResponse(kind="single_line", action="extract", table=TABLE, reason="readable")
    monkeypatch.setattr(reader.client.models, "generate_content",
                        lambda **kwargs: SimpleNamespace(parsed=None, text=answer.model_dump_json()))
    assert reader.extract(b"png") == (TABLE, "main-model")


def test_missing_table_is_invalid_response(monkeypatch):
    from types import SimpleNamespace
    from app.extractors import ReadingResponse
    reader = GeminiExtractor("not-a-real-key", "main-model")
    answer = ReadingResponse(kind="single_line", action="extract", table=None, reason="")
    monkeypatch.setattr(reader.client.models, "generate_content", lambda **kwargs: SimpleNamespace(parsed=answer))
    with pytest.raises(ExtractionError) as caught:
        reader.extract(b"png")
    assert caught.value.code == "invalid_response"


def test_quota_error_redacts_provider_message():
    reader, _ = extractor_with({"main-model": api_error(429), "fallback-model": api_error(429)})
    with pytest.raises(ExtractionError) as caught:
        reader.extract(b"png")
    assert caught.value.code == "quota"
    assert caught.value.model == "fallback-model"
    assert ": test" not in str(caught.value)


def test_retry_only_busy_model_and_skip_quota_during_cooldown(monkeypatch):
    monkeypatch.setattr("app.extractors.time.sleep", lambda _: None)
    clock = [0]
    monkeypatch.setattr("app.extractors.time.monotonic", lambda: clock[0])
    answers = {"main-model": api_error(429), "fallback-model": api_error(503)}
    reader, calls = extractor_with(answers)
    with pytest.raises(ExtractionError):
        reader.extract(b"image")
    assert calls == ["main-model", "fallback-model", "fallback-model"]
    assert [item["http"] for item in reader.attempts] == [429, 503, 503]
    answers["fallback-model"] = TABLE
    assert reader.extract(b"new")[1] == "fallback-model"
    assert reader.attempts[0]["result"] == "quota_cooldown"
    clock[0] += 61
    answers["main-model"] = TABLE
    assert reader.extract(b"next")[1] == "main-model"
    assert reader.attempts == [{"model": "main-model", "result": "table"}]


def test_temporary_error_recovers_on_delayed_attempt(monkeypatch):
    monkeypatch.setattr("app.extractors.time.sleep", lambda _: None)
    reader = GeminiExtractor("test", "one")
    answers = iter([api_error(503), TABLE])

    def ask(model, png):
        result = next(answers)
        if isinstance(result, Exception):
            raise result
        return result

    reader._ask = ask
    assert reader.extract(b"graph") == (TABLE, "one")
    assert [a["result"] for a in reader.attempts] == ["provider_busy", "table"]


def test_third_model_precedes_retries_and_preserves_trace(monkeypatch):
    reader = GeminiExtractor("test", "one", "two", "three")

    def ask(model, png):
        if model == "one":
            raise api_error(429)
        if model == "two":
            raise api_error(503)
        return TABLE

    monkeypatch.setattr(reader, "_ask", ask)
    assert reader.extract(b"graph") == (TABLE, "three")
    assert [a["result"] for a in reader.attempts] == ["quota", "provider_busy", "table"]
    assert reader.extract(b"next") == (TABLE, "three")
    assert reader.attempts[0]["result"] == "quota_cooldown"


def test_model_deduplication_and_capped_calls(monkeypatch):
    assert GeminiExtractor("test", "one", "two", "one").models == ["one", "two"]
    reader = GeminiExtractor("test", "one", "two", "three")
    monkeypatch.setattr("app.extractors.time.sleep", lambda _: None)

    def busy(*args):
        raise api_error(503)

    reader._ask = busy
    with pytest.raises(ExtractionError):
        reader.extract(b"image")
    assert [a["model"] for a in reader.attempts] == ["one", "two", "three", "one"]


def test_all_exhausted_models_skip_further_calls():
    reader, calls = extractor_with({"main-model": api_error(429), "fallback-model": api_error(429)})
    for _ in range(2):
        with pytest.raises(ExtractionError) as failure:
            reader.extract(b"image")
        assert failure.value.code == "quota"
    assert len(calls) == 2
    assert all(item["result"] == "quota_cooldown" for item in reader.attempts)


def test_repeated_busy_model_goes_last_then_gets_probed_again(monkeypatch):
    now = [1.0]
    monkeypatch.setattr("app.extractors.time.monotonic", lambda: now[0])
    answers = {"main-model": api_error(503), "fallback-model": TABLE}
    reader, calls = extractor_with(answers)
    for _ in range(3):
        assert reader.extract(b"photo")[1] == "fallback-model"
    assert calls == ["main-model", "fallback-model"] * 2 + ["fallback-model"]
    now[0] += 91
    answers["main-model"] = TABLE
    assert reader.extract(b"again")[1] == "main-model"


def test_deprioritized_model_remains_available_if_alternative_fails():
    answers = {"main-model": api_error(503), "fallback-model": TABLE}
    reader, calls = extractor_with(answers)
    for _ in range(2):
        reader.extract(b"photo")
    answers.update({"main-model": TABLE, "fallback-model": api_error(503)})
    assert reader.extract(b"another")[1] == "main-model"
    assert calls[-2:] == ["fallback-model", "main-model"]
