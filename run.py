#!/usr/bin/env python3
"""Set up and run Drishti AI locally, on macOS, Linux or Windows."""

import argparse
import json
import os
import secrets
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from urllib.request import ProxyHandler, build_opener

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
VENV = BACKEND / ".venv"
PYTHON = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
REQUIREMENTS = BACKEND / "requirements.txt"


def run(command, cwd, **kwargs):
    return subprocess.run([str(part) for part in command], cwd=cwd, check=True, **kwargs)


def capture(command, cwd):
    return run(command, cwd, capture_output=True, text=True).stdout.strip()


def python_ready():
    if not PYTHON.is_file():
        return False
    # Validate the actual versions, not just that the venv directory exists.
    code = """
import importlib.metadata as m
import sys
from pathlib import Path
assert sys.version_info >= (3, 12)
for line in Path('requirements.txt').read_text().splitlines():
    if line.strip() and not line.startswith('#'):
        name, expected = line.split('==')
        assert m.version(name) == expected, name
"""
    try:
        capture([PYTHON, "-c", code], BACKEND)
        capture([PYTHON, "-m", "pip", "check"], BACKEND)
        return True
    except (OSError, subprocess.CalledProcessError):
        return False


def frontend_ready(npm):
    try:
        lock = json.loads((FRONTEND / "package-lock.json").read_text(encoding="utf-8"))["packages"]
        installed = json.loads(capture([npm, "ls", "--all", "--json"], FRONTEND))["dependencies"]
        direct = lock[""].get("dependencies", {}) | lock[""].get("devDependencies", {})
        return all(installed[name]["version"] == lock[f"node_modules/{name}"]["version"] for name in direct)
    except (OSError, subprocess.CalledProcessError, ValueError, KeyError):
        return False


def setup(skip_install):
    if sys.version_info < (3, 12):
        raise RuntimeError("Use Python 3.12 or newer (3.13 recommended), e.g. python3.13 run.py.")
    node = shutil.which("node")
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if not node or not npm:
        raise RuntimeError("Install Node.js 20 or newer (including npm), then retry.")
    version = capture([node, "--version"], FRONTEND)
    if int(version.lstrip("v").split(".")[0]) < 20:
        raise RuntimeError(f"Node.js 20+ is required; found {version}.")

    if not python_ready():
        if skip_install:
            raise RuntimeError("Backend dependencies are missing or out of date. Run without --skip-install.")
        if not PYTHON.is_file():
            print("Creating backend/.venv...", flush=True)
            run([sys.executable, "-m", "venv", VENV], ROOT)
        print("Installing backend dependencies...", flush=True)
        run([PYTHON, "-m", "pip", "install", "-r", REQUIREMENTS], BACKEND)
        if not python_ready():
            raise RuntimeError("Backend dependency check failed. Check the virtual environment and retry.")

    if not frontend_ready(npm):
        if skip_install:
            raise RuntimeError("Frontend dependencies are missing or out of date. Run without --skip-install.")
        print("Installing frontend dependencies from package-lock.json...", flush=True)
        run([npm, "ci", "--include=dev"], FRONTEND)
        if not frontend_ready(npm):
            raise RuntimeError("Frontend dependency check failed.")
    print(f"Dependencies ready: {capture([PYTHON, '--version'], BACKEND)}, Node {version}", flush=True)
    return node


def app_environment(live, live_tutor):
    env = os.environ.copy()
    env.update(
        DRISHTI_DATA_DIR=str(BACKEND / ".runtime" / ("live" if live else "demo")),
        DRISHTI_SEED_DEMO="1",
        DRISHTI_JUDGE_MODE="0",
        DRISHTI_EXTRACTOR="gemini" if live else "mock",
        DRISHTI_TUTOR="gemini" if live_tutor else "offline",
    )
    if not live:
        # Even a populated backend/.env cannot accidentally enable Gemini.
        env["GEMINI_API_KEY"] = ""
    return env


def check_port(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        # Match normal server restart semantics: a closed listener can leave
        # connections in TIME_WAIT, which should not block immediate relaunch.
        if os.name != "nt":
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.settimeout(1)
        if sock.connect_ex(("127.0.0.1", port)) == 0:
            raise RuntimeError(f"Cannot use localhost:{port}. Stop any existing app using that port and retry.")
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        if os.name != "nt":
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind(("127.0.0.1", port))
        except OSError as exc:
            raise RuntimeError(f"Cannot use localhost:{port}. Stop any existing app using that port and retry. ({exc})") from exc


def wifi_address():
    """This computer's address on the Wi-Fi or hotspot, which a phone can open."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        try:
            # Sends nothing: it only asks which network card would be used.
            sock.connect(("192.0.2.1", 80))
            address = sock.getsockname()[0]
        except OSError:
            address = ""
    if not address or address.startswith("127."):
        raise RuntimeError("--phone needs a network. Connect this computer to Wi-Fi or to the phone's hotspot, then retry.")
    return address


def wait_until_ready(process, url, timeout=45):
    opener = build_opener(ProxyHandler({}))
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"Server exited before becoming ready: {url}")
        try:
            with opener.open(url, timeout=1) as response:
                return response.read()
        except OSError:
            time.sleep(0.3)
    raise RuntimeError(f"Server did not become ready: {url}")


def stop(processes):
    for process in reversed(processes):
        if process.poll() is None:
            process.terminate()
    for process in reversed(processes):
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def remove_temporary(temporary, timeout=10):
    """Delete the judge's temporary folder.

    On Windows the virtual environment's Python runs the server in a second
    process, which can hold the database for a moment after it was stopped.
    """
    deadline = time.monotonic() + timeout
    while True:
        try:
            return temporary.cleanup()
        except PermissionError:
            if time.monotonic() >= deadline:
                raise
            time.sleep(0.2)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--judge", action="store_true", help="Fresh, disposable rehearsal using the built frontend and no API key.")
    modes.add_argument("--verify", action="store_true", help="Run the isolated judge smoke check and exit.")
    parser.add_argument("--live", action="store_true", help="Use Gemini extraction with backend/.env credentials.")
    parser.add_argument("--live-tutor", action="store_true", help="Also enable Gemini tutoring (requires --live).")
    parser.add_argument("--phone", action="store_true", help="Also let a phone on the same Wi-Fi open the app, to photograph a graph. Uses the built frontend.")
    parser.add_argument("--setup-only", action="store_true", help="Install/check dependencies without starting servers.")
    parser.add_argument("--skip-install", action="store_true", help="Require installed dependencies; do not download anything.")
    parser.add_argument("--backend-port", type=int, default=8000)
    parser.add_argument("--frontend-port", type=int, default=5173)
    args = parser.parse_args()
    judge = args.judge or args.verify
    if judge and (args.live or args.live_tutor or args.setup_only):
        parser.error("--judge/--verify cannot be combined with --live, --live-tutor or --setup-only")
    if args.phone and (args.verify or args.setup_only):
        parser.error("--phone cannot be combined with --verify or --setup-only")
    if args.live_tutor and not args.live:
        parser.error("--live-tutor requires --live")
    if not all(1024 <= port <= 65535 for port in (args.backend_port, args.frontend_port)) or args.backend_port == args.frontend_port:
        parser.error("Choose two different ports between 1024 and 65535.")
    backend_url = f"http://127.0.0.1:{args.backend_port}"
    frontend_url = f"http://127.0.0.1:{args.frontend_port}"

    processes = []
    temporary = None
    try:
        node = setup(args.skip_install)
        if args.setup_only:
            return 0
        env = app_environment(args.live, args.live_tutor)
        # Respect a configured password; otherwise generate a local, per-run code.
        env["DRISHTI_TEMP_TEACHER_PASSWORD"] = secrets.token_urlsafe(18)
        env["DRISHTI_TEMP_ADMIN_PASSWORD"] = secrets.token_urlsafe(18)
        if judge:
            runtime = BACKEND / ".runtime"
            runtime.mkdir(exist_ok=True)
            temporary = tempfile.TemporaryDirectory(prefix="judge-", dir=runtime)
            env.update(DRISHTI_JUDGE_MODE="1", DRISHTI_DATA_DIR=temporary.name,
                       DRISHTI_TEACHER_PASSWORD=env["DRISHTI_TEMP_TEACHER_PASSWORD"],
                       DRISHTI_ADMIN_PASSWORD=env["DRISHTI_TEMP_ADMIN_PASSWORD"], DRISHTI_STT_CLOUD="0",
                       DRISHTI_TEACHER_COOKIE_SECURE="0", DRISHTI_KEEP_DAYS="90")
        configured = judge or run([PYTHON, "-c", "from app.config import get_settings; import os; get_settings(); print(bool(os.environ.get('DRISHTI_TEACHER_PASSWORD')))"],
                         BACKEND, env=env, capture_output=True, text=True).stdout.strip() == "True"
        env["DRISHTI_ALLOWED_ORIGINS"] = f"http://localhost:{args.frontend_port},{frontend_url}"
        phone_url = f"http://{wifi_address()}:{args.frontend_port}" if args.phone else ""
        if phone_url:
            env["DRISHTI_ALLOWED_ORIGINS"] += "," + phone_url
        admin_configured = judge or run([PYTHON, "-c", "from app.config import get_settings; import os; get_settings(); print(bool(os.environ.get('DRISHTI_ADMIN_PASSWORD')))"], BACKEND, env=env, capture_output=True, text=True).stdout.strip() == "True"
        frontend_env = {k: v for k, v in env.items() if k not in {"DRISHTI_TEACHER_PASSWORD", "DRISHTI_TEMP_TEACHER_PASSWORD", "DRISHTI_ADMIN_PASSWORD", "DRISHTI_TEMP_ADMIN_PASSWORD", "GEMINI_API_KEY"}}
        if args.live:
            result = run([PYTHON, "-c", "from app.config import get_settings; print(bool(get_settings().gemini_api_key))"],
                         BACKEND, env=env, capture_output=True, text=True)
            if result.stdout.strip() != "True":
                raise RuntimeError("Live mode requires GEMINI_API_KEY in backend/.env or the environment.")
        for port in (args.backend_port, args.frontend_port):
            check_port(port)
        vite = str(FRONTEND / "node_modules/vite/bin/vite.js")
        # A phone gets the built app, like a judge: the development server
        # also serves source files, so it stays on this computer only.
        built = judge or args.phone
        if built:
            print("Building the frontend...", flush=True)
            run([node, vite, "build"], FRONTEND, env=frontend_env)
        backend = subprocess.Popen(
            [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(args.backend_port)],
            cwd=BACKEND, env=env,
        )
        processes.append(backend)
        health = json.loads(wait_until_ready(backend, backend_url + "/health"))
        if health["extractor"] != env["DRISHTI_EXTRACTOR"] or health["tutor"] != env["DRISHTI_TUTOR"] or health["judge_mode"] != judge:
            raise RuntimeError("Backend started in the wrong mode.")
        # Start Vite directly to avoid leaving an npm child process running on exit.
        frontend = subprocess.Popen(
            [node, vite, *(["preview"] if built else []), "--host", "0.0.0.0" if args.phone else "127.0.0.1",
             "--strictPort", "--port", str(args.frontend_port)],
            cwd=FRONTEND, env=frontend_env | {"GEMINI_API_KEY": "", "DRISHTI_BACKEND_PORT": str(args.backend_port)},
        )
        processes.append(frontend)
        wait_until_ready(frontend, frontend_url + "/")
        proxy_health = json.loads(wait_until_ready(frontend, frontend_url + "/api/health"))
        if proxy_health != health:
            raise RuntimeError("Frontend API proxy did not reach the expected backend.")
        if args.verify:
            from scripts.demo_smoke import verify
            verify(frontend_url, env["DRISHTI_TEACHER_PASSWORD"])
            return 0
        print("\nDrishti AI is ready!", flush=True)
        print(f"Mode: {'Gemini extraction' if args.live else 'Demo (mock extraction, no Gemini key)'}; tutor: {health['tutor']}")
        print(f"Student: {frontend_url}/#/\nTeacher: {frontend_url}/#/teacher\nAPI:     {backend_url}/docs")
        if phone_url:
            print(f"Phone:   {phone_url}/#/teacher  (on the same Wi-Fi, or with this computer on the phone's hotspot)")
            print("         Anyone on that network can open the app while it runs. Teacher pages still need the password.")
            print("         If the phone cannot open it, allow Node.js in the firewall for private networks.")
        if judge:
            print("Judge rehearsal only: temporary data is discarded on exit. Participant sessions are disabled.")
        if judge or not configured:
            print(f"Temporary teacher password (private, valid for this run): {env['DRISHTI_TEMP_TEACHER_PASSWORD']}")
        else:
            print("Teacher password: use your configured DRISHTI_TEACHER_PASSWORD (at least 12 characters).")
        if judge or not admin_configured:
            print(f"Temporary admin password (username admin): {env['DRISHTI_TEMP_ADMIN_PASSWORD']}")
        else:
            print("Admin password: use your configured DRISHTI_ADMIN_PASSWORD (username admin).")
        print("Press Ctrl+C to stop both servers.", flush=True)
        while all(process.poll() is None for process in processes):
            time.sleep(0.5)
        raise RuntimeError("One of the servers stopped.")
    except KeyboardInterrupt:
        return 0
    except (RuntimeError, OSError, subprocess.CalledProcessError, AssertionError) as exc:
        print(f"Launch or verification failed: {exc}", file=sys.stderr)
        return 1
    finally:
        stop(processes)
        if temporary is not None:
            remove_temporary(temporary)


if __name__ == "__main__":
    sys.exit(main())
