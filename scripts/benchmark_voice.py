"""Run the offline voice regression suite. No device access or provider calls."""
import argparse
import csv
from datetime import datetime, timezone
import hashlib
from html import escape
import json
import os
from pathlib import Path
import re
from subprocess import run
import sys
from tempfile import TemporaryDirectory
from time import perf_counter

ROOT = Path(__file__).resolve().parents[1]
FRONT = ROOT / "frontend"
CASES = FRONT / "scripts/voice-cases.tsv"
sys.path.insert(0, str(ROOT / "backend"))

from fastapi.testclient import TestClient
from app.config import Settings, get_settings
from app.main import create_app
from app.transcription import Transcriber, AUDIO_TYPES, MAX_AUDIO_BYTES

TARGETS = {"natural": 95, "pause": 98, "sequence": 90, "safety": 100, "echo": 100, "reading": 100}
LABELS = {"natural": "Single commands", "pause": "Pause only", "sequence": "Ordered steps",
          "safety": "Background ignored", "echo": "Narration ignored", "reading": "Tutor readings"}


def observe(cases, tmp):
    source, result = tmp / "cases.json", tmp / "observed.json"
    source.write_text(json.dumps(cases), encoding="utf8")
    run(["node", "node_modules/vitest/vitest.mjs", "run", "--config", "scripts/voice.config.js"],
        cwd=FRONT, env={**os.environ, "VOICE_INPUT": str(source), "VOICE_OUTPUT": str(result)}, check=True)
    for case, observed in zip(cases, json.loads(result.read_text()), strict=True):
        case["observed"] = observed
        case["pass"] = observed == case["expected"] and not case.get("error")
        del case["text"]  # Never report private transcripts.


def readings(tmp):
    catalog = json.loads((ROOT / "shared/motion-lessons.json").read_text(encoding="utf8"))
    settings = Settings(data_dir=tmp / "data", voice_dir=tmp / "no-voice", teacher_password="temporary-benchmark")
    with TestClient(create_app(settings)) as client:
        for graph in catalog:
            for i, point in enumerate(graph["points"]):
                x, y = point["x"], point["y"]
                unit = graph["x_axis"]["unit"]
                prompt = f"What is the distance at {x:g} {unit}?"
                response = client.post("/tutor/turn", json={"lesson_id": graph["id"], "answer": prompt,
                                                             "lang": "en", "level": 0})
                response.raise_for_status()
                answer = response.json()
                spoken = answer["reply"]
                values = [float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", spoken)]
                y_unit = {"km": "kilometre", "m": "metre"}[graph["y_axis"]["unit"]]
                ok = (answer["kind"] == "reading" and answer["reading_x"] == x and values == [x, y]
                      and answer["level"] == 0 and answer["verdict"] is None
                      and unit.rstrip("s") in spoken and re.search(rf"\b{y_unit}s?\b", spoken) is not None)
                yield {"group":"reading", "lang":"en", "id":f"{graph['id']}-{i}", "prompt":prompt,
                       "expected": f"{x:g} {unit}, {y:g} {graph['y_axis']['unit']}", "observed":spoken,
                       "returned_reading": answer["kind"] == "reading", "pass":ok}


def recordings(directory, cases):
    # No API key or cloud fallback, even if enabled in backend/.env.
    local = Transcriber(Settings(stt_model_dir=get_settings().stt_model_dir))
    if local.mode != "local":
        raise SystemExit("Install the local Whisper model before running --clips.")
    mime = {ext: kind for kind, ext in AUDIO_TYPES.items()}
    prompts = {c["id"]: c for c in cases}
    for file in sorted(directory.iterdir()):
        if not file.is_file() or file.suffix.lower() not in mime or file.stem not in prompts:
            continue
        case = dict(prompts[file.stem], source="clip")
        start = perf_counter()
        try:
            if file.stat().st_size > MAX_AUDIO_BYTES:
                raise ValueError("oversize")
            case["text"] = local.transcribe(file.read_bytes(), mime[file.suffix.lower()], case["lang"],
                                             commands=case["group"] == "safety")
        except Exception as exc:
            case.update(text="", error=type(exc).__name__)
        case["transcription_ms"] = round(1000*(perf_counter()-start))
        yield case


def summarize(rows):
    for source in ("script", "api", "clip"):
        for group, target in TARGETS.items():
            subset = [r for r in rows if r["source"] == source and r["group"] == group]
            if not subset:
                continue
            passed = sum(bool(r["pass"]) for r in subset)
            score = 100 * passed / len(subset)
            yield dict(source=source, group=group, passed=passed, total=len(subset),
                       percent=round(score, 2), target=target, met=score >= target)


def report(data):
    html = """<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>Drishti • Voice reliability</title><style>
body{max-width:1060px;margin:auto;padding:4vw;font:17px/1.5 system-ui;color:#123353;background:#f1f8ff}
h1{font-size:clamp(2rem,5vw,4rem);letter-spacing:-.045em;margin:0}summary,button{cursor:pointer;font-weight:700}
details,section{background:white;border:1px solid #bbd6eb;border-radius:16px;padding:18px;margin:12px 0}
small{color:#465f76}button{padding:12px;background:#104b81;color:white;border:0;border-radius:10px}
article{border-top:1px solid #dae6ee;margin-top:12px;padding:12px 0;overflow-wrap:anywhere}
.good{color:#126348}.bad{color:#a32b15}body.misses .goodrow{display:none}
</style><h1>Voice reliability</h1>"""
    html += f"<small>DRISHTI AI · {data['utc']} · {data['suite']}</small>"
    html += """<section>Script results use simulated final transcripts, speech and playback in the student app.
API cases check English readings against the lesson catalog. Clip results, if present, use local Whisper.
Gemini, microphone capture, room acoustics, end-to-end latency and independent learner completion remain unmeasured.</section>
<button onclick="this.setAttribute('aria-pressed',document.body.classList.toggle('misses'))" aria-pressed=false>Toggle failures only</button>"""
    for m in data["metrics"]:
        color = "good" if m["met"] else "bad"
        html += (f'<details><summary class="{color}">{m["source"].upper()} · {LABELS[m["group"]]} · '
                 f'{m["passed"]}/{m["total"]} · {m["percent"]}% · goal ≥{m["target"]}%</summary>')
        for row in data["cases"]:
            if (row["source"], row["group"]) != (m["source"], m["group"]):
                continue
            state = "PASS" if row["pass"] else "FAIL"
            if row.get("returned_reading") is False:
                state = "FAIL · No reading returned"
            css = "goodrow" if row["pass"] else "bad"
            html += (f'<article class="{css}"><b>{state} · {escape(row["id"])} · {row["lang"]}</b> '
                     f'{escape(row["prompt"])}<br>Expected {escape(row["expected"])} · '
                     f'Observed {escape(row.get("error", row["observed"]))}</article>')
        html += "</details>"
    return html + "</html>"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--clips", type=Path, help="Local consented test recordings, named by case ID")
    parser.add_argument("--check", action="store_true", help="Exit 1 when a measured target is missed")
    args = parser.parse_args()
    with CASES.open(encoding="utf8") as f:
        cases = [dict(row, source="script", prompt=row["text"]) for row in csv.DictReader(f, delimiter="\t")]
    if len({r["id"] for r in cases}) != len(cases) or len(cases) != 100:
        raise ValueError("Expected 100 unique case IDs")
    if args.clips:
        if not args.clips.is_dir():
            parser.error("--clips requires a directory of recordings")
        clips = list(recordings(args.clips, cases))
        if not clips:
            raise SystemExit("No matching clips. Use filenames such as P01.wav.")
        cases += clips
    with TemporaryDirectory() as folder:
        tmp = Path(folder)
        observe(cases, tmp)
        cases.extend(dict(r, source="api") for r in readings(tmp))
    now = datetime.now(timezone.utc)
    metrics = list(summarize(cases))
    data = dict(utc=now.isoformat(), suite=hashlib.sha256(CASES.read_bytes()).hexdigest()[:12],
                metrics=metrics, cases=cases)
    out = ROOT / "backend/.runtime/benchmarks" / now.strftime("voice-%Y%m%dT%H%M%S%fZ")
    out.mkdir(parents=True)
    (out / "results.json").write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf8")
    (out / "report.html").write_text(report(data), encoding="utf8")
    for m in metrics:
        print(f"{m['source']} {m['group']}: {m['passed']}/{m['total']} ({m['percent']}%)")
    print(out / "report.html")
    return int(args.check and any(not m["met"] for m in metrics))


if __name__ == "__main__":
    sys.exit(main())
