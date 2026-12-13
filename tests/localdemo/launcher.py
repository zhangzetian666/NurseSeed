"""Windows loopback-only authorization server. Separate from the production entry point."""
import argparse
import ctypes
from ctypes import wintypes
import hmac
from http.client import HTTPConnection
import json
import logging
import os
from pathlib import Path
import secrets
import socket
import sys
import threading

from cryptography.fernet import Fernet
from flask import Flask, request, session, redirect, render_template
from waitress import create_server
from werkzeug.security import generate_password_hash

if not getattr(sys, "frozen", False):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))
import app as service

HOST, PORT = "127.0.0.1", 18788
PHONE = "13900000000"


class Blob(ctypes.Structure):
    _fields_ = [("size", wintypes.DWORD), ("buffer", ctypes.c_void_p)]


def protect_data(data, decrypt=False):
    """Windows DPAPI, bound to the current user's profile, with no interactive prompts."""
    src = ctypes.create_string_buffer(data)
    blob = Blob(len(data), ctypes.cast(src, ctypes.c_void_p))
    dest = Blob()
    lib = ctypes.WinDLL("crypt32", use_last_error=True)
    convert = lib.CryptUnprotectData if decrypt else lib.CryptProtectData
    if not convert(ctypes.byref(blob), None, None, None, None, 1, ctypes.byref(dest)):
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        return ctypes.string_at(dest.buffer, dest.size)
    finally:
        ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(dest.buffer))


class LocalServer:
    def __init__(self, directory, port):
        directory.mkdir(parents=True, exist_ok=True)
        self.address = f"{HOST}:{port}"
        self.api_address = f"{HOST}:{port - 1}"
        self.api_ready = False
        self.origin = "http://" + self.address
        self.internal = "https://" + self.address
        self.directory = directory
        self.config = directory / "settings.dpapi"
        self.db = directory / "accounts.sqlite3"
        self.lock = threading.Lock()
        self.active = None
        if self.config.exists():
            config = json.loads(protect_data(self.config.read_bytes(), decrypt=True))
            self.active = self.load(config)
        elif self.db.exists():
            raise RuntimeError("已有授权数据但缺少加密配置，已停止启动以避免覆盖。请从备份恢复配置。")
        self.setup = self.make_setup()

    def load(self, config):
        app = service.create_app({**config, "origin": self.internal}, self.db, local_demo=True)
        app.config.update(SESSION_COOKIE_NAME="nurseseed-local-admin", SESSION_COOKIE_SECURE=False)
        app.context_processor(lambda: {"local_api_pending": not self.api_ready})
        return app

    def initialize(self, username, password):
        with self.lock:
            if self.active or self.config.exists():
                return
            config = {
                "username": username,
                "key": Fernet.generate_key().decode("ascii"),
                "admin_hash": generate_password_hash(password, method="pbkdf2:sha256:1000000"),
            }
            payload = protect_data(json.dumps(config).encode("utf-8"))
            draft = self.directory / ("settings-" + secrets.token_hex(8) + ".tmp")
            try:
                with draft.open("xb") as stream:
                    stream.write(payload)
                    stream.flush()
                    os.fsync(stream.fileno())
                draft.rename(self.config)  # On Windows rename cannot replace an existing file.
            finally:
                draft.unlink(missing_ok=True)
            app = self.load(config)
            app.extensions["auth_store"].authorize(PHONE)
            self.active = app

    def make_setup(self):
        app = Flask(__name__, template_folder=str(Path(service.__file__).parent / "templates"),
                    static_folder=str(Path(service.__file__).parent / "static"))
        app.config.update(SECRET_KEY=secrets.token_bytes(32), MAX_CONTENT_LENGTH=4096,
                          SESSION_COOKIE_NAME="nurseseed-setup", SESSION_COOKIE_SAMESITE="Strict",
                          SESSION_COOKIE_HTTPONLY=True, TRUSTED_HOSTS=[HOST])

        @app.after_request
        def secure(response):
            response.headers.update({"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
                                     "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY",
                                     "Content-Security-Policy": "default-src 'none'; style-src 'self'; "
                                     "form-action 'self'; base-uri 'none'; frame-ancestors 'none'"})
            return response

        @app.get("/")
        @app.get("/admin/")
        @app.get("/admin")
        @app.route("/setup", methods=["GET", "POST"])
        def setup():
            if self.active:
                return redirect("/admin", 303)
            error = ""
            if request.method == "POST":
                csrf = session.get("csrf")
                if not csrf or not hmac.compare_digest(csrf.encode(), request.form.get("csrf", "").encode()):
                    return "页面已失效，请重新打开后台。", 403
                name = request.form.get("username", "").strip()
                password = request.form.get("password", "")
                try:
                    service.validate_admin(name, password, minimum=4)
                except service.Refused as err:
                    error = str(err)
                if not error and password != request.form.get("confirm", ""):
                    error = "两次输入的密码不一致。"
                if not error:
                    self.initialize(name, password)
                    session.clear()
                    return redirect("/admin", 303)
            csrf = session.setdefault("csrf", secrets.token_urlsafe(32))
            return render_template("setup.html", csrf=csrf, error=error)

        @app.post("/api/<operation>")
        def pending(operation):
            return {"error": "请先在本机后台创建管理员账号，再使用已授权的手机号登录。"}, 503

        return app

    def api(self, env, start_response):
        # The USB tunnel may only reach native client APIs. It never serves the administrator UI.
        if (env.get("REMOTE_ADDR") != HOST or env.get("HTTP_HOST") != self.api_address
                or env.get("REQUEST_METHOD") != "POST" or env.get("HTTP_ORIGIN") is not None
                or env.get("PATH_INFO") not in ("/api/login", "/api/session", "/api/logout", "/api/mini-code")):
            start_response("404 Not Found", [("Content-Type", "text/plain")])
            return [b"Not found"]
        env["HTTP_HOST"] = self.address
        env["wsgi.url_scheme"] = "https"
        return (self.active or self.setup)(env, start_response)

    def __call__(self, env, start_response):
        origin = env.get("HTTP_ORIGIN")
        if (env.get("REMOTE_ADDR") != HOST or env.get("HTTP_HOST") != self.address
                or env.get("PATH_INFO", "").startswith("/api/")
                or (origin is not None and origin != self.origin)
                or env.get("HTTP_SEC_FETCH_SITE") == "cross-site"):
            start_response("403 Forbidden", [("Content-Type", "text/plain")])
            return [b"Local access only"]
        # Production is HTTPS-only. Only trusted loopback requests reach this local adapter.
        env["wsgi.url_scheme"] = "https"
        if origin is not None:
            env["HTTP_ORIGIN"] = self.internal
        app = self.active or self.setup
        return app(env, start_response)


def start_api(local, port):
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        sock.bind((HOST, port))
    except OSError:
        sock.close()
        return None
    api = create_server(local.api, sockets=[sock], threads=4, channel_timeout=20,
                        max_request_body_size=65536, expose_tracebacks=False)
    threading.Thread(target=api.run, daemon=True).start()
    local.api_ready = True
    print("用户端接口已就绪。", flush=True)
    return api


def wait_for_stop(stop):
    if sys.stdin:
        for line in sys.stdin:
            if line.strip().lower() == "stop":
                stop.set()
                return


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-open", action="store_true", help="只启动服务，不打开浏览器")
    parser.add_argument("--test-profile", help="自动化测试使用的独立空目录")
    parser.add_argument("--test-port", type=int)
    args = parser.parse_args()
    if args.test_port and not (args.test_profile and args.no_open):
        parser.error("--test-port 必须与 --test-profile 和 --no-open 同时使用")
    port = args.test_port or PORT
    directory = (Path(args.test_profile) if args.test_profile else
                 Path(os.environ["LOCALAPPDATA"]) / "NurseSeed-Admin")
    logging.getLogger("waitress").setLevel(logging.CRITICAL)
    if sys.stdout and not sys.stdout.isatty():
        sys.stdout.reconfigure(encoding="utf-8")
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        try:
            sock.bind((HOST, port))
        except OSError:
            print(f"管理端口已占用。如果已启动后台，请打开 http://{HOST}:{port}/admin")
            if not args.no_open:
                input("按回车退出。")
            return 1
        try:
            local = LocalServer(directory, port)
        except Exception:
            print("无法加载本机后台。请检查是否使用原 Windows 账户，并保留设置和数据库备份。")
            if not args.no_open:
                input("按回车退出。")
            return 1
        server = create_server(local, sockets=[sock], threads=5, channel_timeout=20,
                               max_request_body_size=service.MAX_REQUEST + 1, expose_tracebacks=False)
        worker = threading.Thread(target=server.run, daemon=True)
        worker.start()
        api = None
        try:
            conn = HTTPConnection(HOST, port, timeout=5)
            try:
                conn.request("GET", "/admin")
                reply = conn.getresponse()
                if reply.status != 200 or b'name="csrf"' not in reply.read():
                    raise SystemExit("本机管理页未能通过自检。")
            finally:
                conn.close()
            api = start_api(local, port - 1)
            if not api:
                print("请在记录旧版名单后关闭旧版服务。新版会自动接入用户端。", flush=True)
            print(f"""
  护研智核  |  授权管理 1.6

  管理地址   {local.origin}/admin
  本机数据   {directory}

  首次使用请在浏览器创建主管理员账号，以后使用自己的账号和密码登录。
  主管理员可在「管理员设置」中添加其他管理员。
  请使用演示信息。在「护研智核 本机联调.exe」中输入已授权的手机号即可登录。
  首次创建后台时会自动授权演示号码 {PHONE}。
  保持本窗口开启。输入 stop 后回车可停止后台，保存的账号及授权仍会保留。
""", flush=True)
            if not args.no_open:
                try:
                    if getattr(sys, "frozen", False):
                        ctypes.windll.kernel32.SetDllDirectoryW(None)
                    os.startfile(local.origin + "/admin")
                except OSError:
                    print("请复制上面的地址并用浏览器打开。")
            stop = threading.Event()
            threading.Thread(target=wait_for_stop, args=(stop,), daemon=True).start()
            while worker.is_alive() and not stop.wait(1):
                if not api:
                    api = start_api(local, port - 1)
        except KeyboardInterrupt:
            pass
        finally:
            if api:
                api.close()
                api.task_dispatcher.shutdown()
            server.close()
            server.task_dispatcher.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
