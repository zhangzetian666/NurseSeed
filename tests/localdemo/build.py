"""Run inside a Windows virtual environment with the pinned demo dependencies."""
import argparse
from pathlib import Path
import subprocess
import sys

from notices import write_notices

ROOT = Path(__file__).resolve().parents[2]
TMP = ROOT / "build" / "localdemo"
parser = argparse.ArgumentParser()
parser.add_argument("--dist", type=Path, default=ROOT / "交付" / "本机联调 1.6")
DIST = parser.parse_args().dist.resolve()
TMP.mkdir(parents=True, exist_ok=True)
subprocess.run([
    sys.executable, "-m", "PyInstaller", "--onefile", "--console", "--noconfirm",
    "--noupx", "--name", "护研智核管理后台", "--icon", str(ROOT / "src" / "app.ico"),
    "--paths", str(ROOT / "server"),
    "--add-data", str(ROOT / "server" / "templates") + ":templates",
    "--add-data", str(ROOT / "server" / "static") + ":static",
    "--specpath", str(TMP), "--workpath", str(TMP / "work"), "--distpath", str(DIST),
    str(ROOT / "tests" / "localdemo" / "launcher.py"),
], cwd=ROOT, check=True)
write_notices(DIST / "Licenses")
