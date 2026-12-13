"""Build the Ubuntu 22.04 x86_64 server bundle from an explicit, secret-free file list."""
import hashlib
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
from web_assets import build as build_web

ROOT = Path(__file__).resolve().parents[1]
SERVER = ROOT / "server"
OUTPUT = ROOT / "交付" / "NurseSeed-server-1.6-ubuntu22.04-x64.tar.gz"


def main():
    OUTPUT.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp) / "nurseseed-auth"
        wheels = folder / "wheelhouse"
        wheels.mkdir(parents=True)
        build_web(folder / "web")
        files = ["app.py", "storage.py", "literature.py", "mini_code.py", "deploy.sh", "requirements.txt",
                 "test_auth.py", "test_literature.py", "test_mini_code.py", "README.md",
                 "static/admin.css", *[p.relative_to(SERVER) for p in (SERVER / "templates").glob("*.html")]]
        for rel in files:
            target = folder / rel
            target.parent.mkdir(exist_ok=True)
            target.write_bytes((SERVER / rel).read_text(encoding="utf-8-sig").encode())
        platform_args = [item for name in ("manylinux_2_34_x86_64", "manylinux_2_28_x86_64",
                                            "manylinux_2_17_x86_64", "manylinux2014_x86_64")
                         for item in ("--platform", name)]
        # pip evaluates dependency markers against the build interpreter even
        # with --python-version. cryptography needs this extra wheel on 3.10.
        target_deps = ["typing-extensions>=4.13.2"]
        subprocess.run([sys.executable, "-m", "pip", "download", "--disable-pip-version-check",
                        "--only-binary=:all:", *platform_args, "--implementation", "cp",
                        "--abi", "cp310", "--python-version", "3.10", "-r", str(folder / "requirements.txt"),
                        *target_deps, "-d", str(wheels)], check=True)
        paths = sorted(p for p in folder.rglob("*") if p.is_file())
        manifest = "".join(hashlib.sha256(p.read_bytes()).hexdigest()+"  "+p.relative_to(folder).as_posix()+"\n"
                           for p in paths)
        (folder / "SHA256SUMS").write_bytes(manifest.encode())
        with tarfile.open(OUTPUT, "w:gz", format=tarfile.GNU_FORMAT) as archive:
            for path in [*paths, folder / "SHA256SUMS"]:
                info = archive.gettarinfo(str(path), path.relative_to(tmp).as_posix())
                info.mode = 0o755 if path.name == "deploy.sh" else 0o644
                info.uid = info.gid = 0
                info.uname = info.gname = ""
                with path.open("rb") as stream:
                    archive.addfile(info, stream)
        with tarfile.open(OUTPUT) as archive:
            for path in paths:
                data = archive.extractfile(path.relative_to(tmp).as_posix()).read()
                assert data == path.read_bytes()
    print(OUTPUT.name, hashlib.sha256(OUTPUT.read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
