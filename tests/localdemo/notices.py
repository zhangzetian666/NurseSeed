"""Collect the license texts distributed with the bundled runtime and packages."""
from importlib.metadata import distribution
from pathlib import Path
import sys


def write_notices(directory):
    directory.mkdir(exist_ok=True, parents=True)
    parts = [f"Python {sys.version.split()[0]}",
             (Path(sys.base_prefix) / "LICENSE.txt").read_text(encoding="utf-8")]
    for name in ("Flask", "Werkzeug", "Jinja2", "MarkupSafe", "blinker", "click",
                 "itsdangerous", "waitress", "cryptography", "cffi", "pycparser", "Pillow", "PyInstaller"):
        dist = distribution(name)
        for entry in dist.files:
            if entry.name.upper().startswith(("LICENSE", "COPYING")):
                parts.extend([f"{name} {dist.version} / {entry.name}",
                              entry.read_text(encoding="utf-8")])
    (directory / "NurseSeed-Local-Server-Licenses.txt").write_text(
        "\n\n".join(parts), encoding="utf-8")


if __name__ == "__main__":
    write_notices(Path(__file__).resolve().parents[2] / "交付" / "本机联调 1.7" / "Licenses")
