"""Local-only authorization demo. This module is never imported by the deployed service."""
import argparse
from contextlib import contextmanager
import ctypes
from http.client import HTTPConnection
import logging
import os
from pathlib import Path
import secrets
import socket
import sqlite3
import sys
import threading

from cryptography.fernet import Fernet
from waitress import create_server
from werkzeug.security import generate_password_hash

if not getattr(sys, "frozen", False):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))
import app as service


HOST, PORT = "127.0.0.1", 18787
ADDRESS = f"{HOST}:{PORT}"
ORIGIN = "http://" + ADDRESS
INTERNAL_ORIGIN = "https://" + ADDRESS
PHONE = "13900000000"
CLIENT = "护研智核 本机联调.exe"


class DemoStore(service.Store):
    """Keep the real schema and transactions, but discard everything on process exit."""

    def __init__(self, path, key):
        self.lock = threading.Lock()
        self.db = sqlite3.connect(":memory:", isolation_level=None, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys=ON")
        super().__init__(path, key)

    @contextmanager
    def connection(self, write=False):
        with self.lock, self.db:
            if write:
                self.db.execute("BEGIN IMMEDIATE")
            yield self.db


def create_demo(password):
    config = {
        "origin": INTERNAL_ORIGIN,
        "key": Fernet.generate_key().decode("ascii"),
        "admin_hash": generate_password_hash(password, method="pbkdf2:sha256:1000000"),
    }
    # Scope the in-memory database to this test process, before starting any workers.
    original = service.Store
    try:
        service.Store = DemoStore
        application = service.create_app(config, ":memory:")
    finally:
        service.Store = original
    store = application.extensions["auth_store"]
    store.authorize(PHONE)
    application.config.update(SESSION_COOKIE_NAME="nurseseed-local-admin",
                              SESSION_COOKIE_SECURE=False)

    def loopback(env, start_response):
        origin = env.get("HTTP_ORIGIN")
        if (env.get("REMOTE_ADDR") != HOST or env.get("HTTP_HOST") != ADDRESS
                or (origin is not None and origin != ORIGIN)
                or env.get("HTTP_SEC_FETCH_SITE") == "cross-site"):
            start_response("403 Forbidden", [("Content-Type", "text/plain")])
            return [b"Local demo only"]
        # Only the exact loopback origin can enter this adapter. Production host,
        # CSRF and cookie checks stay intact in server/app.py.
        env["wsgi.url_scheme"] = "https"
        if origin is not None:
            env["HTTP_ORIGIN"] = INTERNAL_ORIGIN
        return application(env, start_response)

    return loopback, store


def open_windows():
    if getattr(sys, "frozen", False):
        # Prevent bundled Python DLLs from affecting the browser or .NET client.
        ctypes.windll.kernel32.SetDllDirectoryW(None)
        directory = Path(sys.executable).resolve().parent
    else:
        directory = Path(__file__).resolve().parents[2] / "交付" / "本机联调"
    try:
        os.startfile(ORIGIN + "/admin")
    except OSError:
        print("无法自动打开浏览器，请手动打开上方管理地址。", flush=True)
    try:
        os.startfile(str(directory / CLIENT), cwd=str(directory))
    except OSError:
        print(f"请手动启动同一文件夹中的「{CLIENT}」。", flush=True)


def wait_for_stop(stop):
    if sys.stdin:
        for line in sys.stdin:
            if line.strip().lower() == "stop":
                stop.set()
                return


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-open", action="store_true", help="不打开浏览器和客户端")
    args = parser.parse_args()
    logging.getLogger("waitress").setLevel(logging.CRITICAL)
    if sys.stdout and not sys.stdout.isatty():
        sys.stdout.reconfigure(encoding="utf-8")
        if not args.no_open:
            raise SystemExit("请双击启动程序，在独立的控制台窗口中查看临时口令。")
    password = secrets.token_urlsafe(15)
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        try:
            sock.bind((HOST, PORT))
        except OSError:
            print("本机端口 18787 不可用。请检查是否已有授权后台正在运行。", flush=True)
            if not args.no_open:
                input("按回车键退出。")
            return 1
        application, store = create_demo(password)
        server = create_server(application, sockets=[sock], threads=3, channel_timeout=20,
                               max_request_body_size=65536, expose_tracebacks=False)
        worker = threading.Thread(target=server.run, daemon=True)
        worker.start()
        try:
            # HTTPConnection talks directly to 127.0.0.1 and never uses system proxies.
            conn = HTTPConnection(HOST, PORT, timeout=5)
            try:
                conn.request("GET", "/admin")
                reply = conn.getresponse()
                if reply.status != 200 or b'name="csrf"' not in reply.read():
                    raise SystemExit("本机管理页未能通过自检。")
            finally:
                conn.close()
            print(f"""
  护研智核  |  本机联调

  管理地址     {ORIGIN}/admin
  临时管理口令 {password}
  已授权测试号 {PHONE}

  请在管理页输入上方口令，点击「生成登录码」。
  再将测试号和 8 位登录码填入本机联调客户端。

  仅用于本机测试，请勿录入真实信息。
  关闭窗口、按 Ctrl+C 或输入 stop 后回车将清除本次数据。
""", flush=True)
            if not args.no_open:
                open_windows()
            stop = threading.Event()
            threading.Thread(target=wait_for_stop, args=(stop,), daemon=True).start()
            while worker.is_alive() and not stop.wait(0.5):
                pass
        except KeyboardInterrupt:
            pass
        finally:
            server.close()
            server.task_dispatcher.shutdown()
            store.db.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
