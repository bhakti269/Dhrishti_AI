"""A Kannada voice for browsers that have none, such as Chrome.

It runs on this computer: nothing is sent to any service. It is optional. Set
it up with requirements-voice.txt and scripts/get_kannada_voice.py; without it
the app works as before (Edge has its own Kannada voice).

eSpeak NG turns the text into sounds, and the Piper voice speaks them.
"""

import array
import ctypes
import io
import json
import logging
import re
import threading
import unicodedata
import wave
from functools import lru_cache
from pathlib import Path

log = logging.getLogger("drishti")

SPEAKER = 0  # one of the 45 people in the recordings
MAX_CHARS = 1500
PAUSE = re.compile(r"([.,:;?!।]+)(?=\s|$)")  # not the point in 97.22
OTHER_LANGUAGE = re.compile(r"\([a-z-]+\)")  # eSpeak's "(en)" and "(kn)" marks
IPA = 0x02
UTF8 = 1
NO_SOUND_OUTPUT = 2


class VoiceError(Exception):
    pass


# eSpeak is shared by the whole program: it is started once and does one text at
# a time, also when there are several voices (each test client has its own).
_espeak_turn = threading.Lock()


@lru_cache(maxsize=1)
def _start_espeak() -> ctypes.CDLL:
    import espeakng_loader

    espeak = ctypes.CDLL(espeakng_loader.get_library_path())
    espeak.espeak_TextToPhonemes.restype = ctypes.c_char_p
    espeak.espeak_TextToPhonemes.argtypes = [ctypes.POINTER(ctypes.c_char_p), ctypes.c_int, ctypes.c_int]
    data = str(espeakng_loader.get_data_path()).encode()
    if espeak.espeak_Initialize(NO_SOUND_OUTPUT, 0, data, 0) < 0 or espeak.espeak_SetVoiceByName(b"kn") != 0:
        raise VoiceError("eSpeak NG could not start.")
    return espeak


class KannadaVoice:
    def __init__(self, folder: Path):
        self.folder = folder
        self._lock = threading.Lock()
        self._tts = None
        self.speak = lru_cache(maxsize=300)(self._speak)  # readings are heard again and again

    @property
    def ready(self) -> bool:
        if not (self.folder / "voice.onnx").is_file():
            return False
        try:
            import espeakng_loader  # noqa: F401
            import sherpa_onnx  # noqa: F401
        except ImportError:
            return False
        return True

    def warm_up(self) -> None:
        try:
            self.speak("ಕನ್ನಡ.")  # what the app says when Kannada is chosen
        except VoiceError as exc:
            log.warning("Kannada voice: %s", exc)

    def _load(self) -> None:
        import sherpa_onnx

        vits = sherpa_onnx.OfflineTtsVitsModelConfig(
            model=str(self.folder / "voice.onnx"),
            tokens=str(self.folder / "tokens.txt"),
            noise_scale=0.5,
            noise_scale_w=0.333,
        )
        model = sherpa_onnx.OfflineTtsModelConfig(vits=vits, num_threads=2)
        self._tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=model))
        self._new_config = sherpa_onnx.GenerationConfig
        self._letters = json.loads((self.folder / "letters.json").read_text(encoding="utf-8"))

    def _ipa(self, text: str) -> str:
        """The sounds of a text, e.g. "nˈimiʂˌɐ"."""
        rest = ctypes.c_char_p(text.encode())
        parts = []
        with _espeak_turn:
            espeak = _start_espeak()
            while rest.value:
                parts.append((espeak.espeak_TextToPhonemes(ctypes.byref(rest), UTF8, IPA) or b"").decode())
        return OTHER_LANGUAGE.sub("", " ".join(parts))

    def sounds(self, text: str) -> str:
        """The sounds and pauses of a text, in the letters the voice knows."""
        pieces = PAUSE.split(text)
        sounds = ""
        for said, mark in zip(pieces[::2], [*pieces[1::2], ""]):
            if said.strip():
                sounds += self._ipa(said.strip())
            if mark:
                sounds += "." if mark[-1] in ".।!" else mark[-1]
                sounds += " "
        sounds = unicodedata.normalize("NFD", sounds.strip())
        known, i = "", 0
        while i < len(sounds):
            size = 2 if sounds[i : i + 2] in self._letters else 1  # "ai" is one sound
            known += self._letters.get(sounds[i : i + size], "")
            i += size
        return known

    def _speak(self, text: str) -> bytes:
        """The text as a WAV file."""
        try:
            with self._lock:
                if self._tts is None:
                    self._load()
                sounds = self.sounds(text)
                if not any(letter.isalpha() for letter in sounds):
                    raise VoiceError("There is nothing to say in this text.")
                config = self._new_config()
                config.sid = SPEAKER
                config.phoneme_codepoints = [[ord(letter) for letter in sounds]]
                audio = self._tts.generate("", config)
        except VoiceError:
            raise
        except Exception as exc:
            log.exception("The Kannada voice failed")
            raise VoiceError("The Kannada voice failed.") from exc
        if len(audio.samples) == 0:
            raise VoiceError("The Kannada voice gave no sound.")
        samples = array.array("h", (int(max(-1.0, min(1.0, s)) * 32767) for s in audio.samples))
        file = io.BytesIO()
        with wave.open(file, "wb") as out:
            out.setnchannels(1)
            out.setsampwidth(2)
            out.setframerate(audio.sample_rate)
            out.writeframes(samples.tobytes())
        return file.getvalue()
