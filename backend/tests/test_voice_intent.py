from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app import voice_intent
from app.config import Settings
from app.main import create_app

BODY = {"lang": "en", "text": "Can you take me to the second lesson?", "consent": True}


@pytest.fixture
def live(tmp_path, monkeypatch):
    client = TestClient(create_app(Settings(data_dir=tmp_path, tutor="gemini", gemini_api_key="fake")))
    sdk = MagicMock()
    monkeypatch.setattr(voice_intent, "make_client", sdk)
    return client, sdk.return_value.__enter__.return_value.models.generate_content


def test_intent_disabled_by_default(tmp_path):
    client = TestClient(create_app(Settings(data_dir=tmp_path)))
    assert client.post("/voice/intent", json=BODY).status_code == 409


def test_route_forwards_only_command_and_language(live):
    client, generate = live
    generate.return_value.text = '{"steps":[{"action":"open lesson","lesson":2}]}'
    response = client.post("/voice/intent", json=BODY)
    assert response.json() == {"action": "open lesson", "lesson": 2}
    assert generate.call_args.kwargs["contents"] == '{"text":"Can you take me to the second lesson?","lang":"en"}'


def test_origin_and_input_checks(live):
    client, generate = live
    assert client.post("/voice/intent", json=BODY, headers={"origin": "https://other.example"}).status_code == 403
    for changes in ({"text": " "}, {"text": "a"*241}, {"consent": False}, {"answer": "x"}, {"lang": "xx"}):
        assert client.post("/voice/intent", json={**BODY, **changes}).status_code == 422
    generate.assert_not_called()


@pytest.mark.parametrize("output", [
    '{"action":"submit answer","lesson":0}', '{"action":"open lesson","lesson":0}',
    '{"action":"play","lesson":1}', '{"action":"play","lesson":0,"extra":"x"}',
    '{"action":"open lesson","lesson":true}', '[]', 'not json',
])
def test_invalid_provider_reply_fails_closed(live, output):
    client, generate = live
    generate.return_value.text = '{"steps":[' + output + ']}'
    assert client.post("/voice/intent", json=BODY).status_code == 503


def test_provider_failure_does_not_echo_text(live):
    client, generate = live
    generate.side_effect = RuntimeError(BODY["text"])
    response = client.post("/voice/intent", json=BODY)
    assert response.status_code == 503
    assert BODY["text"] not in response.text


@pytest.mark.parametrize("action", ["again", "previous one", "next one", "other one", "explain that",
                                    "slower please", "start over simply", "current reading",
                                    "rewind reading", "guided exploration", "compare readings"])
def test_context_resolved_by_device_only(live, action):
    client, generate = live
    generate.return_value.text = '{"steps":[{"action":"' + action + '","lesson":0}]}'
    response = client.post("/voice/intent", json={**BODY, "text": "Please explain that bit"})
    assert response.json() == {"action": action, "lesson": 0}
    assert client.post("/voice/intent", json={**BODY, "history": ["private"]}).status_code == 422
    generate.assert_called_once()


def test_voice_sequence_round_trip(live):
    import json
    client, generate = live
    plan = {"steps": [{"action": name, "lesson": 2 if name == "open lesson" else 0}
                      for name in ["open lesson", "describe graph", "slow speed", "play", "hint"]]}
    generate.return_value.text = json.dumps(plan)
    assert client.post("/voice/intent", json=BODY).json() == plan


@pytest.mark.parametrize("actions", [
    [], ["play"] * 7, ["hint", "next"], ["next", "open lesson"], ["play", "unknown"],
    ["play", "clear answer"], ["play", "submit answer"], ["play", "again"], ["play", "next lesson"],
])
def test_reject_whole_invalid_sequence(live, actions):
    import json
    client, generate = live
    generate.return_value.text = json.dumps({"steps": [
        {"action": name, "lesson": 1 if name == "open lesson" else 0} for name in actions
    ]})
    assert client.post("/voice/intent", json=BODY).status_code == 503
