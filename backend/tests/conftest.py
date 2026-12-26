"""Keep tests independent of developer credentials, proxies and local data."""

from tempfile import TemporaryDirectory

import pytest


def pytest_configure(config):
    # app.main creates its default application during test collection, so
    # configure the environment before any test module imports it.
    config.drishti_test_data = TemporaryDirectory(prefix="drishti-tests-")
    config.drishti_test_env = pytest.MonkeyPatch()
    for name, value in {
        "GEMINI_API_KEY": "",
        "DRISHTI_EXTRACTOR": "mock",
        "DRISHTI_TUTOR": "offline",
        "DRISHTI_DATA_DIR": config.drishti_test_data.name,
        "DRISHTI_SEED_DEMO": "0",
        "DRISHTI_KEEP_DAYS": "90",
        "DRISHTI_TEACHER_PASSWORD": "",
        "DRISHTI_TEMP_TEACHER_PASSWORD": "",
        "NO_PROXY": "*",
        "no_proxy": "*",
    }.items():
        config.drishti_test_env.setenv(name, value)


def pytest_unconfigure(config):
    config.drishti_test_env.undo()
    config.drishti_test_data.cleanup()
