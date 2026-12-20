"""Shared Gemini settings for the extractor and the tutor."""

import httpx
import httpx2
from google import genai
from google.genai import types

# 429: free-tier limit used up. 500/502/503/504: Google's side is busy, failing
# or timed out (504 "Deadline expired" happened on a real upload).
# For these the fallback model is tried; other errors (a bad key, say) stop at once.
TRY_FALLBACK_CODES = {429, 500, 502, 503, 504}

# A person is waiting, so each request gets at most this long. The SDK's own
# retries are switched off: by default it retries a busy model 5 times with
# waits of up to a minute, which kept an upload hanging for minutes. We try
# the fallback model instead.
REQUEST_TIMEOUT_MS = 40_000

# google-genai sends requests with the httpx2 package (older versions used
# httpx), and the two packages' errors are unrelated classes, so catch both.
TIMEOUT_ERRORS = (httpx2.TimeoutException, httpx.TimeoutException)
NETWORK_ERRORS = (httpx2.TransportError, httpx.TransportError)


def make_client(api_key: str, timeout_ms: int = REQUEST_TIMEOUT_MS) -> genai.Client:
    if not api_key:
        raise ValueError("A Gemini API key is needed.")
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            timeout=timeout_ms,
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )


def model_list(model: str, fallback_model: str | None) -> list[str]:
    return [model] + ([fallback_model] if fallback_model and fallback_model != model else [])
