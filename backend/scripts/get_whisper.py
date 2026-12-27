"""Install verified local Whisper weights once, outside version control."""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from shutil import copyfileobj

FILES = {
    "config.json": "a73a28cdfe1c43ccc7202fa333d1f89c202477271407ae9a7f19afa52039cac8",
    "tokenizer.json": "fb7b63191e9bb045082c79fd742a3106a12c99513ab30df4a0d47fa6cb6fd0ab",
    "vocabulary.txt": "34ce3fe1c5041027b3f8d42912270993f986dbc4bb34cf27f951e34a1e453913",
    "model.bin": "dcb76c6586fc06cbdac6dd21f14cfd129cc4cdd9dce19bf4ffa62e59cbe6e6d1",
}


def install():
    target = Path(__file__).resolve().parents[1] / "voices" / "whisper-tiny"
    target.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target) as folder:
        for name, digest in FILES.items():
            path = target / name
            if path.is_file() and sha256(path.read_bytes()).hexdigest() == digest:
                continue
            tmp = Path(folder) / name
            url = f"https://huggingface.co/Systran/faster-whisper-tiny/resolve/main/{name}"
            with urlopen(url, timeout=120) as src, tmp.open("wb") as out:
                copyfileobj(src, out)
            if sha256(tmp.read_bytes()).hexdigest() != digest:
                raise ValueError(f"Unexpected model file: {name}")
            tmp.replace(path)
    print("Whisper files verified. Restart Drishti to enable local speech.")


if __name__ == "__main__":
    install()
