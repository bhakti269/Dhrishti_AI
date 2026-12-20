"""Turn a graph image into a GraphTable.

Two extractors share one interface, so the rest of the backend does not
care which is used:

- MockExtractor returns a fixed table. Tests use it, and it runs with no
  key and no internet.
- GeminiExtractor sends the image to a Gemini vision model. The model
  only READS the graph; all checks and maths happen in plain code
  (validation.py), and a teacher confirms the table before students hear it.
"""

from typing import Protocol

import httpx
import httpx2
from google import genai
from google.genai import errors, types
from pydantic import ValidationError

from .schemas import Axis, GraphTable, Point


class ExtractionError(RuntimeError):
    """The image could not be read into a table."""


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

Read the ONE main line graph in the image and return:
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
  pixels). For a straight piece of the line give only its two ends.

How to read values from a photo:
- The page may be tilted, curved or photographed at an angle. Read every
  value against the printed grid lines and axis ticks, following the grid
  as it is drawn, never against the edges of the image.
- If a point lies on a grid line, or where two grid lines cross, report
  that grid value exactly (for example 150, not 147).
- If a point lies between grid lines, estimate it from the two nearest
  grid lines and mention it in confidence_notes.
- Points that look level along the grid have the same value.
- confidence_notes: name any value you could not read clearly and what you
  assumed. Write "" if everything was clear.

Report only what is drawn. Do not explain what the graph means or what
happened (for example, do not say whether anything stopped or moved)."""


# 429: free-tier limit used up. 500/502/503/504: Google's side is busy, failing
# or timed out (504 "Deadline expired" happened on a real upload).
# For these the fallback model is tried; other errors (a bad key, say) stop at once.
TRY_FALLBACK_CODES = {429, 500, 502, 503, 504}

# A teacher is waiting, so each request gets at most this long. The SDK's own
# retries are switched off: by default it retries a busy model 5 times with
# waits of up to a minute, which kept an upload hanging for minutes. We try
# the fallback model instead.
REQUEST_TIMEOUT_MS = 40_000

# google-genai sends requests with the httpx2 package (older versions used
# httpx), and the two packages' errors are unrelated classes, so catch both.
TIMEOUT_ERRORS = (httpx2.TimeoutException, httpx.TimeoutException)
NETWORK_ERRORS = (httpx2.TransportError, httpx.TransportError)


class GeminiExtractor:
    def __init__(self, api_key: str, model: str, fallback_model: str | None = None):
        if not api_key:
            raise ValueError("A Gemini API key is needed for the Gemini extractor.")
        self.client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(
                timeout=REQUEST_TIMEOUT_MS,
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )
        self.models = [model] + ([fallback_model] if fallback_model and fallback_model != model else [])

    def _ask(self, model: str, png: bytes) -> GraphTable:
        response = self.client.models.generate_content(
            model=model,
            contents=[types.Part.from_bytes(data=png, mime_type="image/png"), PROMPT],
            config=types.GenerateContentConfig(
                temperature=0,  # the same image should give the same reading
                response_mime_type="application/json",
                response_schema=GraphTable,
            ),
        )
        if isinstance(response.parsed, GraphTable):
            return response.parsed
        return GraphTable.model_validate_json(response.text or "")

    def extract(self, png: bytes) -> tuple[GraphTable, str]:
        last_error = "unknown error"
        for model in self.models:
            for _attempt in range(2):  # one retry if the answer is not valid JSON
                try:
                    return self._ask(model, png), model
                except (ValidationError, ValueError) as exc:
                    last_error = f"{model} returned a table we could not read ({type(exc).__name__})."
                except errors.APIError as exc:
                    last_error = f"{model} refused the request (HTTP {exc.code}): {str(exc.message)[:200]}"
                    if exc.code in TRY_FALLBACK_CODES:
                        break  # limit used up or model busy: try the fallback model
                    raise ExtractionError(last_error) from exc
                except TIMEOUT_ERRORS:
                    last_error = f"{model} did not answer within {REQUEST_TIMEOUT_MS // 1000} seconds."
                    break  # too slow: try the fallback model
                except NETWORK_ERRORS as exc:
                    raise ExtractionError(f"Could not reach Gemini ({type(exc).__name__}). Check the internet connection.") from exc
        raise ExtractionError(last_error)


def make_extractor(kind: str, api_key: str, model: str, fallback_model: str) -> Extractor:
    if kind == "gemini":
        return GeminiExtractor(api_key, model, fallback_model)
    if kind == "mock":
        return MockExtractor()
    raise ValueError(f"Unknown extractor: {kind!r} (use 'gemini' or 'mock').")
