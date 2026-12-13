"""Run python tests/AccessCheck/check.py with server requirements and .NET 10 installed."""
from contextlib import contextmanager
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
from threading import Thread, Timer

from cryptography.fernet import Fernet
from flask import request
from werkzeug.security import generate_password_hash
from werkzeug.serving import make_server, WSGIRequestHandler

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "server"))
from app import create_app


class Quiet(WSGIRequestHandler):
    def log(self, *args):
        pass


@contextmanager
def admin(client, action):
    """Pause the client while an administrator changes the test database."""
    if client.stdout.readline().strip() != action:
        raise RuntimeError(f"Expected admin action {action}")
    yield
    client.stdin.write("OK\n")
    client.stdin.flush()


def main():
    subprocess.run(["dotnet", "build", "--nologo", "-v:q"], cwd=HERE, check=True)
    with tempfile.TemporaryDirectory() as folder:
        config = {
            "origin": "https://127.0.0.1:18997",
            "key": Fernet.generate_key().decode(),
            "admin_hash": generate_password_hash(secrets.token_urlsafe(), method="pbkdf2:sha256:500"),
        }
        app = create_app(config, Path(folder) / "auth.sqlite")
        store = app.extensions["auth_store"]
        first, second = "13900000001", "13900000002"
        store.authorize(first)

        @app.before_request
        def check_payload():
            if request.path == "/api/login" and set(request.get_json()) != {
                "phone", "deviceId", "deviceName", "platform"
            }:
                return {"error": "Unexpected login fields"}, 400

        def local_proxy(environ, start_response):
            # Simulate the production TLS terminator only for this isolated loopback listener.
            environ["wsgi.url_scheme"] = "https"
            return app(environ, start_response)

        with make_server("127.0.0.1", 18997, local_proxy, request_handler=Quiet) as server:
            worker = Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                with subprocess.Popen(["dotnet", "bin/Debug/net10.0/AccessCheck.dll"], cwd=HERE,
                                      stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as client:
                    watchdog = Timer(40, client.kill)
                    watchdog.start()
                    try:
                        with admin(client, "UNBIND"):
                            account = store.overview(first)["accounts"][0]
                            store.manage(account["id"], "unbind", account["devices"][1]["id"])
                        with admin(client, "AUTHORIZE"):
                            store.authorize(second)
                            uid = store.overview(second)["accounts"][0]["id"]
                        with admin(client, "REVOKE"):
                            store.manage(uid, "logout_all")
                        with admin(client, "DISABLE"):
                            store.manage(uid, "disable")
                        with admin(client, "EXPIRE"):
                            store.manage(uid, "enable")
                            store.manage(uid, "update", expires="2001-01-01")
                        if client.wait() != 0:
                            raise RuntimeError("AccessCheck client failed")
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
