"""Run python tests/AccessCheck/check.py with server requirements and .NET 10 installed."""
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
from threading import Thread, Timer

from cryptography.fernet import Fernet
from werkzeug.security import generate_password_hash
from werkzeug.serving import make_server, WSGIRequestHandler

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "server"))
from app import create_app


class Quiet(WSGIRequestHandler):
    def log(self, *args):
        pass


def main():
    subprocess.run(["dotnet", "build", "--nologo", "-v:q"], cwd=HERE, check=True)
    with tempfile.TemporaryDirectory() as folder:
        config = {
            "origin": "https://127.0.0.1:18787",
            "key": Fernet.generate_key().decode(),
            "admin_hash": generate_password_hash(secrets.token_urlsafe(), method="pbkdf2:sha256:500"),
        }
        app = create_app(config, Path(folder) / "auth.sqlite")
        store = app.extensions["auth_store"]
        phones = ("13900000001", "13900000002")
        for phone in phones:
            store.authorize(phone)
        users = [store.overview(phone)["accounts"][0]["id"] for phone in phones]

        def local_proxy(environ, start_response):
            # Simulate the production TLS terminator only for this isolated loopback listener.
            environ["wsgi.url_scheme"] = "https"
            return app(environ, start_response)

        with make_server("127.0.0.1", 18787, local_proxy, request_handler=Quiet) as server:
            worker = Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                with subprocess.Popen(["dotnet", "bin/Debug/net10.0/AccessCheck.dll"], cwd=HERE,
                                      stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as client:
                    watchdog = Timer(40, client.kill)
                    watchdog.start()
                    try:
                        for uid in users:
                            client.stdin.write(store.manage(uid, "issue") + "\n")
                        client.stdin.flush()
                        if client.stdout.readline().strip() != "REVOKE":
                            raise RuntimeError("Client stopped before revocation")
                        store.manage(users[1], "logout_all")
                        client.stdin.write("OK\n")
                        client.stdin.flush()
                        if client.wait() != 0:
                            raise RuntimeError("Client failed revocation check")
                    finally:
                        watchdog.cancel()
                        if client.poll() is None:
                            client.kill()
            finally:
                server.shutdown()
                worker.join()
    print("AccessCheck PASS")


if __name__ == "__main__":
    main()
