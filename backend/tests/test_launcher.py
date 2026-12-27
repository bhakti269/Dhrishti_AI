"""The launcher's clean-up when Windows still holds the judge database."""

import importlib.util
from pathlib import Path
import subprocess
import sys
import tempfile

import pytest

spec = importlib.util.spec_from_file_location("launcher", Path(__file__).resolve().parents[2] / "run.py")
launcher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(launcher)


def test_folder_is_removed_once_another_process_lets_go(tmp_path):
    folder = tempfile.TemporaryDirectory(dir=tmp_path)
    database = Path(folder.name) / "drishti.db"
    code = "import sys, time; f = open(sys.argv[1], 'w'); print('open', flush=True); time.sleep(1)"
    with subprocess.Popen([sys.executable, "-c", code, str(database)], stdout=subprocess.PIPE, text=True) as holder:
        assert holder.stdout.readline().strip() == "open"
        launcher.remove_temporary(folder)
    assert not Path(folder.name).exists()


def test_a_folder_that_stays_locked_is_still_an_error():
    class Locked:
        def cleanup(self):
            raise PermissionError("in use")

    with pytest.raises(PermissionError):
        launcher.remove_temporary(Locked(), timeout=0.3)
