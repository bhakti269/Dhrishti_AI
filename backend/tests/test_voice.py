"""The optional Kannada voice for browsers that have none."""

import io
import threading
import wave

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.voice import KannadaVoice, VoiceError

VOICE = KannadaVoice(Settings().voice_dir)
needs_voice = pytest.mark.skipif(not VOICE.ready, reason="the Kannada voice is not set up")


def client(tmp_path, voice_dir):
    return TestClient(create_app(Settings(data_dir=tmp_path, voice_dir=voice_dir)))


def test_without_the_voice_the_app_says_so(tmp_path):
    c = client(tmp_path, tmp_path / "none")
    assert c.get("/health").json()["voices"] == []
    assert c.post("/speech", json={"lang": "kn", "text": "ದೂರ"}).status_code == 503


@pytest.mark.parametrize("body", [{"lang": "en", "text": "x"}, {"lang": "kn", "text": ""}, {"lang": "kn", "text": "ದ" * 1501}])
def test_only_short_kannada_texts(tmp_path, body):
    assert client(tmp_path, tmp_path / "none").post("/speech", json=body).status_code == 422


@needs_voice
def test_speaks_a_reading(tmp_path):
    c = client(tmp_path, Settings().voice_dir)
    assert c.get("/health").json()["voices"] == ["kn"]
    reply = c.post("/speech", json={"lang": "kn", "text": "5 ನಿಮಿಷ, 2 ಕಿಲೋಮೀಟರ್"})
    assert reply.headers["content-type"] == "audio/wav"
    with wave.open(io.BytesIO(reply.content)) as sound:
        assert 1 < sound.getnframes() / sound.getframerate() < 6


@needs_voice
def test_sounds_keep_pauses_decimals_and_vowel_pairs():
    VOICE.speak("ದೂರ")  # loads it
    five = VOICE.sounds("ಐದು, ದೂರ.")
    assert VOICE._letters["a\u026a"] in five  # "ai" as one sound
    assert "," in five and five.endswith(".")
    assert "." not in VOICE.sounds("97.22")
    assert "(" not in VOICE.sounds("Space ಒತ್ತಿ")


@needs_voice
def test_a_text_without_any_sound_is_an_error_not_a_crash():
    with pytest.raises(VoiceError):
        VOICE.speak(", .")


@needs_voice
def test_two_voices_can_start_at_the_same_time():
    # Every test client is an app with its own voice; eSpeak used to crash here.
    voices = [KannadaVoice(Settings().voice_dir) for _ in range(3)]
    heard = []
    threads = [threading.Thread(target=lambda v=v: heard.append(v.speak("ದೂರ"))) for v in voices]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert len(heard) == 3 and all(sound[:4] == b"RIFF" for sound in heard)
