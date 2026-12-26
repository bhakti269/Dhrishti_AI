"""Set up the Kannada voice for browsers that have none, such as Chrome.

    python scripts/get_kannada_voice.py

Downloads about 77 MB once and puts it in backend/voices/kannada (not in git).
After that the voice works without internet. (First install requirements-voice.txt.)
The voice is kn_IN-google-medium from huggingface.co/rhasspy/piper-voices, made
from Google's Kannada recordings (openslr.org/79), licence CC BY-SA 4.0.
Each file is checked against the checksum below before it is used.
"""

import argparse
import hashlib
import json
import shutil
import ssl
import sys
import tempfile
import urllib.request
from pathlib import Path

import certifi

FOLDER = Path(__file__).resolve().parent.parent / "voices" / "kannada"
PIPER = "https://huggingface.co/rhasspy/piper-voices/resolve/main/kn/kn_IN/google/medium/"
VOICE, CONFIG = "kn_IN-google-medium.onnx", "kn_IN-google-medium.onnx.json"
FILES = {
    VOICE: (PIPER + VOICE, "f64afb21c0545537f03606f86ea9870235184da53947b4f7c3d4286fb5a9a7b3"),
    CONFIG: (PIPER + CONFIG, "f9f94a32811703e658f19fa0d7cfa3a11301be6d145922fcecc0427b38bfc7b4"),
}


def checked(path: Path, sha256: str) -> bytes:
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != sha256:
        sys.exit(f"{path.name} is not the file we expect, so it was not used. Please try again.")
    return data


def metadata(values: dict) -> bytes:
    """The notes sherpa-onnx needs inside a Piper voice file, as ONNX metadata
    (field 14 of the file, a list of key and value; adding to its end is allowed)."""

    def field(number: int, data: bytes) -> bytes:
        size, n = b"", len(data)
        while n > 127:
            size, n = size + bytes([n & 127 | 128]), n >> 7
        return bytes([number << 3 | 2]) + size + bytes([n]) + data

    return b"".join(
        field(14, field(1, key.encode()) + field(2, str(value).encode())) for key, value in values.items()
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Set up the Kannada voice.")
    parser.add_argument("--from", dest="source", type=Path, help="a folder that already has the two files")
    source = parser.parse_args().source

    with tempfile.TemporaryDirectory() as temporary:
        if source is None:
            source = Path(temporary)
            # Python from python.org on a Mac has no list of trusted certificates.
            trusted = ssl.create_default_context(cafile=certifi.where())
            for name, (url, _) in FILES.items():
                print("Downloading", name, "...", flush=True)
                with urllib.request.urlopen(url, context=trusted, timeout=60) as reply, open(source / name, "wb") as file:
                    shutil.copyfileobj(reply, file)
        voice, config = (checked(source / name, sha256) for name, (_, sha256) in FILES.items())
        config = json.loads(config)

        FOLDER.mkdir(parents=True, exist_ok=True)
        # sherpa-onnx takes one-letter sounds only, so a pair such as "ai" gets a
        # letter of its own, from the range Unicode keeps free for private use.
        numbers = {sound: ids[0] for sound, ids in config["phoneme_id_map"].items()}
        free = map(chr, range(0xE000, 0xE100))
        letters = {sound: sound if len(sound) == 1 else next(free) for sound in numbers}
        (FOLDER / "letters.json").write_text(json.dumps(letters), encoding="utf-8")
        tokens = "".join(f"{letters[sound]} {number}\n" for sound, number in numbers.items())
        (FOLDER / "tokens.txt").write_text(tokens, encoding="utf-8", newline="\n")
        # Last, so a half-finished setup is never taken for a working voice.
        (FOLDER / "voice.onnx").write_bytes(
            voice
            + metadata(
                {
                    "model_type": "vits",
                    "comment": "piper",
                    "language": "Kannada",
                    "voice": config["espeak"]["voice"],
                    "has_espeak": 1,
                    "n_speakers": config["num_speakers"],
                    "sample_rate": config["audio"]["sample_rate"],
                }
            )
        )
    print("The Kannada voice is ready. Restart the backend to use it.")


if __name__ == "__main__":
    main()
