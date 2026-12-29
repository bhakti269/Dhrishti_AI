"""Turn a graph image into a GraphTable.

Two extractors share one interface, so the rest of the backend does not
care which is used:

- MockExtractor returns a fixed table. Tests use it, and it runs with no
  key and no internet.
- GeminiExtractor sends the image to a Gemini vision model. The model
  only READS the graph; all checks and maths happen in plain code
  (validation.py), and a teacher confirms the table before students hear it.
"""

import random
import time
from contextvars import ContextVar
from threading import Lock
from typing import Literal, Protocol

from google.genai import errors, types
from pydantic import BaseModel, ValidationError

from .gemini import NETWORK_ERRORS, REQUEST_TIMEOUT_MS, TIMEOUT_ERRORS, TRY_FALLBACK_CODES, make_client, model_list
from .schemas import Axis, GraphTable, Point


class ExtractionError(RuntimeError):
    """The image could not be read into a table."""

    def __init__(self, message: str, model: str | None = None, code: str = "extraction_failed"):
        super().__init__(message)
        self.model = model
        self.code = code


class UnsupportedGraph(ExtractionError):
    """A graph the single-line player cannot represent."""


class UncertainGraph(ExtractionError):
    """The image needs a human reading."""


class ReadingResponse(BaseModel):
    kind: Literal["single_line", "curve", "multiple_lines", "unsupported_axis", "not_line_graph", "uncertain"]
    action: Literal["extract", "review", "reject"]
    table: GraphTable | None
    reason: str



class Extractor(Protocol):
    def extract(self, png: bytes) -> tuple[GraphTable, str]:
        """Return the table and the name of what produced it."""
        ...


class MockExtractor:
    """Always returns the bus A table from our research pack."""

    def extract(self, png: bytes) -> tuple[GraphTable, str]:
        table = GraphTable(
            title="Distance-time graph of a bus",
            x_axis=Axis(label="Time", unit="minutes", min=0, max=10, tick_step=1),
            y_axis=Axis(label="Distance", unit="km", min=0, max=4, tick_step=1),
            points=[Point(x=0, y=0), Point(x=2, y=1), Point(x=4, y=2), Point(x=7, y=2), Point(x=9, y=3)],
            confidence_notes="",
        )
        return table, "mock"


PROMPT = """You read graphs from school textbook pages for blind students.
A teacher will check your answer, so be exact and do not guess silently.

Classify first. The player supports exactly one continuous line made of straight
segments, with numeric linear axes and strictly increasing x. Construction
guides (dotted vertical/horizontal helpers) are not plotted series.
- For curves, multiple data lines, unsupported axes (including logarithmic or
  broken scales), or non-line graphs: kind as appropriate, action "reject",
  table null. Never approximate a curve or merge/select a series.
- If graph type or numeric scales/readings are unclear: kind "uncertain" or
  "single_line", action "review", table null. Do not invent a table.
- Only for a readable supported graph: kind "single_line", action "extract",
  table containing the fields below. Give a brief reason for the decision.

Table fields:
- title: the graph's title or caption as printed. If there is none, write
  "<y axis label>-<x axis label> graph".
- x_axis and y_axis:
  - label: the axis name as printed, without the unit (e.g. "Time").
  - unit: the unit as printed (e.g. "minutes", "min", "km", "m/s").
    If the label is "Time (min)", the label is "Time" and the unit is "min".
  - min and max: the first and last numbers on the axis scale.
  - tick_step: the gap between two neighbouring labelled ticks.
- points: every plotted point and every corner where the line changes
  direction, from left to right, in axis units read from the scale (never
  pixels). Preserve explicit plotted markers even on a straight segment.
  For an unmarked straight piece give only its ends. Do not invent endpoints.

How to read values from a photo:
- The page may be tilted, curved or photographed at an angle. Read every
  value against the printed grid lines and axis ticks, following the grid
  as it is drawn, never against the edges of the image.
- If a point lies on a grid line, or where two grid lines cross, report
  that grid value exactly (for example 150, not 147).
- If a point clearly lies between grid lines, estimate it from the two nearest
  grid lines and mention it in confidence_notes. If the reading cannot be
  made confidently, return review instead.
- Points that look level along the grid have the same value.
- confidence_notes: name any value you could not read clearly and what you
  assumed. Write "" if everything was clear.

Report only what is drawn. Do not explain what the graph means or what
happened (for example, do not say whether anything stopped or moved)."""


class GeminiExtractor:
    def __init__(self, api_key: str, model: str, fallback_model: str | None = None,
                 recovery_model: str | None = None):
        self._health_lock = Lock()
        self._cooldowns = {}
        self._busy = {}
        self._attempts = ContextVar("extraction_attempts")
        self.client = make_client(api_key)
        self.models = model_list(model, fallback_model)
        if recovery_model and recovery_model not in self.models:
            self.models.append(recovery_model)

    def _ask(self, model: str, png: bytes) -> GraphTable:
        response = self.client.models.generate_content(
            model=model,
            contents=[types.Part.from_bytes(data=png, mime_type="image/png"), PROMPT],
            config=types.GenerateContentConfig(
                temperature=0,  # reduce sampling variability; not a determinism guarantee
                response_mime_type="application/json",
                response_schema=ReadingResponse,
            ),
        )
        answer = response.parsed
        if not isinstance(answer, ReadingResponse):
            answer = ReadingResponse.model_validate_json(response.text or "")
        # Classification takes precedence over any contradictory candidate table.
        if answer.kind not in {"single_line", "uncertain"} or answer.action == "reject":
            raise UnsupportedGraph("This image is not a supported single straight-segment graph.", model, "unsupported")
        if answer.kind == "uncertain" or answer.action == "review":
            raise UncertainGraph("The graph or its scale could not be read confidently.", model, "uncertain")
        if answer.table is None:
            raise ValueError("Extract decision has no table")
        return answer.table

    def extract(self, png: bytes) -> tuple[GraphTable, str]:
        # Per-request trace, even when one reader is shared by concurrent uploads.
        trace = []
        self._attempts.set(trace)
        tried = set()
        started = time.monotonic()
        with self._health_lock:
            pending, delayed = [], []
            for model in self.models:
                until, reason = self._cooldowns.get(model, (0, ""))
                if started < until:
                    trace.append({"model": model, "result": reason})
                elif started < self._busy.get(model, (0, 0))[1]:
                    delayed.append(model)
                else:
                    pending.append(model)
            # A busy model is still a last resort, unlike a quota-blocked model.
            pending.extend(delayed)
        if not pending:
            code = "quota" if any(a["result"] == "quota_cooldown" for a in trace) else "provider_error"
            raise ExtractionError("Gemini is cooling down. Please retry shortly.", self.models[0], code)
        retries = 0
        calls = 0
        while pending and calls < 4:
            model = pending.pop(0)
            if model in tried:
                delay = 2**retries + random.uniform(0, .5)
                if time.monotonic() - started + delay >= REQUEST_TIMEOUT_MS / 1000:
                    break
                time.sleep(delay)
                retries += 1
            calls += 1
            trace.append({"model": model})
            try:
                table = self._ask(model, png)
            except (UnsupportedGraph, UncertainGraph) as exc:
                with self._health_lock:
                    self._busy.pop(model, None)
                trace[-1]["result"] = exc.code
                raise
            except (ValidationError, ValueError) as exc:
                last_error = ExtractionError(f"{model} returned a table we could not read ({type(exc).__name__}).", model, "invalid_response")
                if model not in tried:
                    pending.insert(0, model)
            except errors.APIError as exc:
                code = "quota" if exc.code == 429 else "provider_busy" if exc.code >= 500 else "credentials" if exc.code in {401, 403} else "provider_error"
                last_error = ExtractionError(f"{model} refused the request (HTTP {exc.code}).", model, code)
                trace[-1]["http"] = exc.code
                if code == "provider_busy":
                    with self._health_lock:
                        failures = self._busy.get(model, (0, 0))[0] + 1
                        until = time.monotonic() + 90 if failures >= 2 else 0
                        self._busy[model] = (failures, until)
                if exc.code in {429, 404}:
                    with self._health_lock:
                        self._cooldowns[model] = (time.monotonic() + 60,
                                                  "quota_cooldown" if exc.code == 429 else "missing_model")
                if exc.code not in TRY_FALLBACK_CODES and exc.code != 404:
                    trace[-1]["result"] = code
                    raise last_error from exc
                # Try each model once before replaying a transient server error.
                if exc.code >= 500 and model not in tried:
                    pending.append(model)
            except TIMEOUT_ERRORS:
                last_error = ExtractionError(f"{model} did not answer within {REQUEST_TIMEOUT_MS // 1000} seconds.", model, "timeout")
            except NETWORK_ERRORS as exc:
                trace[-1]["result"] = "network"
                raise ExtractionError(f"Could not reach Gemini ({type(exc).__name__}). Check the internet connection.", model, "network") from exc
            else:
                with self._health_lock:
                    self._busy.pop(model, None)
                trace[-1]["result"] = "table"
                return table, model
            tried.add(model)
            trace[-1]["result"] = last_error.code
        raise last_error

    @property
    def attempts(self):
        return list(self._attempts.get(()))


def make_extractor(kind: str, api_key: str, model: str, fallback_model: str,
                   recovery_model: str | None = None) -> Extractor:
    if kind == "gemini":
        return GeminiExtractor(api_key, model, fallback_model, recovery_model)
    if kind == "mock":
        return MockExtractor()
    raise ValueError(f"Unknown extractor: {kind!r} (use 'gemini' or 'mock').")
