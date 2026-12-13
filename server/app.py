"""NurseSeed authorization service. Run directly, behind the supplied TLS proxy."""
import argparse
from datetime import datetime, timedelta
from getpass import getpass
import hmac
import json
import logging
import os
from pathlib import Path
import re
import secrets
from urllib.parse import urlsplit

from cryptography.fernet import Fernet
from flask import Flask, Response, current_app, jsonify, request, session, render_template, redirect, url_for
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

from literature import register_literature
from mini_code import MAX_REQUEST, normalize_code
from storage import Store, Refused, ADMIN_TTL, BAD_SESSION, PLATFORM_LABELS, TOKEN_TTL, ZONE

WEB_COOKIE = "__Host-nurse-web"
WEB_COOKIE_FLAGS = dict(secure=True, httponly=True, samesite="Strict", path="/")
CONFIG = Path(os.environ.get("NURSE_CONFIG", "/etc/nurseseed/config.json"))
DATABASE = Path(os.environ.get("NURSE_DB", "/var/lib/nurseseed/auth.sqlite3"))
MESSAGES = {
    "disable": "已停用该手机号，所有设备已下线。",
    "enable": "已重新启用该手机号。",
    "logout_all": "所有设备已下线，仍可在授权有效期内重新登录。",
    "logout": "已撤销该设备的会话，保留绑定。",
    "unbind": "已解绑，原会话立即失效。",
    "delete": "已删除授权及其所有设备和会话。",
    "update": "已保存备注和授权有效期。",
    "extend": "已延长授权有效期。",
}


def validate_admin(username, password, minimum=12):
    if not re.fullmatch(r"[a-zA-Z0-9._-]{3,32}", username):
        raise Refused("管理员账号需为 3 至 32 位英文字母、数字、点、下划线或短横线。")
    if not minimum <= len(password) <= 128 or not password.strip():
        raise Refused(f"请使用 {minimum} 至 128 个字符的独立密码。")


def check_origin(raw):
    origin = urlsplit(raw)
    if (not origin.hostname or origin.scheme != "https" or origin.path or
            origin.query or origin.fragment or origin.username is not None):
        raise ValueError("请指定无路径的 HTTPS 地址，例如 https://auth.example.com")
    return origin


def web_body():
    if request.method != "POST" or request.headers.get("Origin") != current_app.config["WEB_ORIGIN"]:
        raise Refused("请从本站网页提交请求。", 403)
    if request.mimetype != "application/json":
        raise Refused("请发送 JSON 数据。", 415)
    body = request.get_json()
    if not isinstance(body, dict):
        raise Refused("请发送 JSON 对象。")
    return body


def web_session(identity, *, logout=False):
    token = request.cookies.get(WEB_COOKIE)
    if not token or not identity:
        raise Refused(BAD_SESSION, 401)
    return current_app.extensions["auth_store"].session(
        {"deviceId": identity}, "Bearer " + token, logout=logout, web=True)


def require_web_session():
    """Authenticate a same-origin JSON proxy request without exposing its cookie token."""
    web_body()
    return web_session(request.headers.get("X-Nurse-Device"))


def create_app(config, database, *, local_demo=False):
    origin = check_origin(config["origin"])
    # This option belongs only to the Windows loopback test harness. The deployed
    # entry point never accepts it from the environment, configuration or a request.
    password_min = 4 if local_demo and origin.hostname == "127.0.0.1" else 12
    if not config["admin_hash"].startswith("pbkdf2:sha256:"):
        raise ValueError("请先初始化管理员口令。")
    store = Store(database, config["key"])
    store.init_admin(config.get("username", "admin"), config["admin_hash"])
    app = Flask(__name__)
    app.config.update(
        SECRET_KEY=store.tag("admin-cookie", config["admin_hash"]),
        WEB_ORIGIN=config["origin"],
        MAX_CONTENT_LENGTH=16 * 1024,
        SESSION_COOKIE_NAME="__Host-nurse-admin",
        SESSION_COOKIE_SECURE=True, SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Strict",
        PERMANENT_SESSION_LIFETIME=timedelta(seconds=ADMIN_TTL),
        SESSION_REFRESH_EACH_REQUEST=False, TRUSTED_HOSTS=[origin.hostname],
    )
    app.extensions["auth_store"] = store
    app.jinja_env.globals["password_min"] = password_min
    app.jinja_env.globals["platform_labels"] = PLATFORM_LABELS
    app.json.ensure_ascii = False
    register_literature(app, require_web_session)

    @app.template_filter("localtime")
    def localtime(epoch):
        return datetime.fromtimestamp(epoch, ZONE).strftime("%Y-%m-%d %H:%M:%S")

    @app.template_filter("shorttime")
    def shorttime(epoch):
        return datetime.fromtimestamp(epoch, ZONE).strftime("%m-%d %H:%M:%S")

    @app.before_request
    def protect():
        if not request.is_secure or request.host.lower() != origin.netloc.lower():
            raise Refused("请通过指定 HTTPS 地址访问。", 400)
        if request.path.startswith("/admin"):
            if request.method == "POST":
                csrf = session.get("csrf")
                if not csrf or request.headers.get("Origin", config["origin"]) != config["origin"]:
                    raise Refused("页面已失效，请重新打开管理页。", 403)
                if request.endpoint == "publish_code":
                    if not store.is_admin(session.get("sid")):
                        raise Refused("管理会话已到期，请重新登录。", 401)
                    request.max_content_length = MAX_REQUEST
                    request.max_form_parts = 6
                if not hmac.compare_digest(request.form.get("csrf", "").encode(), csrf.encode()):
                    raise Refused("页面已失效，请重新打开管理页。", 403)
            elif "csrf" not in session:
                session["csrf"] = secrets.token_urlsafe(32)

    @app.after_request
    def headers(response):
        response.headers.update({
            "Cache-Control": "no-store",
            "Content-Security-Policy": "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; "
                                       "base-uri 'none'; frame-ancestors 'none'",
            # Browsers send Origin: null on form POST under no-referrer.
            "Referrer-Policy": "same-origin",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
        })
        return response

    @app.errorhandler(Exception)
    def error(exc):
        if isinstance(exc, Refused):
            message, status = str(exc), exc.status
        elif isinstance(exc, HTTPException):
            status = exc.code
            message = {404: "找不到此页面。", 405: "请求方法不支持。",
                       413: "请求过大。", 415: "请发送 JSON 数据。"}.get(status, "请求格式不正确。")
        else:
            # No request body, client headers, URL query or raw exception values in logs.
            logging.error("authorization service error (%s)", type(exc).__name__)
            status, message = 500, "服务暂时不可用，请稍后重试。"
        if request.path == "/admin/login" and status in (401, 429):
            return render_template("login.html", error=message), status
        if request.path.startswith("/admin"):
            return render_template("error.html", message=message), status
        return {"error": message}, status

    def code_response(digest):
        mime, data = store.code_image(digest)
        return Response(data, mimetype=mime, headers={"Cross-Origin-Resource-Policy": "same-origin"})

    @app.post("/api/mini-code")
    @app.post("/api/web/mini-code")
    def fetch_code():
        store.rate("mini-code-ip", request.remote_addr or "unknown", 120, 60)
        if request.path == "/api/web/mini-code":
            require_web_session()
            body = request.get_json()
        else:
            body = request.get_json()
            if not isinstance(body, dict):
                raise Refused("请发送 JSON 对象。")
            store.session(body, request.headers.get("Authorization", ""))
        return code_response(body.get("sha256"))

    @app.post("/api/login")
    @app.post("/api/session")
    @app.post("/api/logout")
    def api():
        ip = request.remote_addr or "unknown"
        login = request.path == "/api/login"
        if login:
            store.rate("login-ip", ip, 30, 300)
        else:
            store.rate("session-ip", ip, 360, 60)
        body = request.get_json()
        if not isinstance(body, dict):
            raise Refused("请发送 JSON 对象。")
        if login:
            if body.get("platform") == "web":
                raise Refused("网页端请使用网页登录入口。")
            return store.login(body)
        return store.session(body, request.headers.get("Authorization", ""), request.path == "/api/logout")

    @app.post("/api/web/login")
    def web_login():
        body = web_body()
        store.rate("login-ip", request.remote_addr or "unknown", 30, 300)
        account = store.login({**body, "platform": "web"})
        response = jsonify(phone=account["phone"], expiresAt=account["expiresAt"], miniCodeSha=account["miniCodeSha"])
        response.set_cookie(WEB_COOKIE, account["token"], max_age=TOKEN_TTL, **WEB_COOKIE_FLAGS)
        return response

    @app.post("/api/web/session")
    @app.post("/api/web/logout")
    def web_status():
        body = web_body()
        store.rate("session-ip", request.remote_addr or "unknown", 360, 60)
        logout = request.path == "/api/web/logout"
        response = jsonify(web_session(body.get("deviceId"), logout=logout))
        if logout:
            response.delete_cookie(WEB_COOKIE, **WEB_COOKIE_FLAGS)
        return response

    @app.get("/")
    def home():
        return redirect(url_for("admin"))

    @app.get("/admin")
    @app.get("/admin/")
    def admin():
        if not store.is_admin(session.get("sid")):
            return render_template("login.html", notice=session.pop("notice", ""))
        return render_template("accounts.html", notice=session.pop("notice", ""), **store.overview(
            sid=session["sid"],
            page=request.args.get("page", 1, type=int), filter=request.args.get("filter", "all"),
            view=request.args.get("view", "accounts")))

    @app.post("/admin/login")
    def admin_login():
        store.rate("admin-ip", request.remote_addr or "unknown", 5, 900)
        store.rate("admin-global", "all", 25, 900)
        username = request.form.get("username", "")
        expected, password_hash, revision = store.credentials(username)
        password = request.form.get("password", "")
        if (not password_min <= len(password) <= 256 or not check_password_hash(password_hash, password)
                or not hmac.compare_digest(expected.encode(), username.encode())):
            store.audit("admin_login", success=False)
            raise Refused("管理员账号或密码不正确。", 401)
        if session.get("sid"):
            store.stop_admin(session["sid"])
        session.clear()
        session.permanent = True
        session.update(sid=store.start_admin(revision), csrf=secrets.token_urlsafe(32))
        return redirect(url_for("admin"), 303)

    @app.post("/admin/logout")
    def admin_logout():
        if session.get("sid"):
            store.stop_admin(session["sid"])
        session.clear()
        return redirect(url_for("admin"), 303)

    def require_admin():
        if not store.is_admin(session.get("sid")):
            raise Refused("管理会话已到期，请重新登录。", 401)
        store.rate("admin-action", session["sid"], 60, 60)

    @app.get("/admin/mini-code/<digest>")
    def preview_code(digest):
        require_admin()
        return code_response(digest)

    @app.post("/admin/mini-code/upload")
    def publish_code():
        return change_code(True)

    @app.post("/admin/mini-code/remove")
    def remove_code():
        return change_code(False)

    def change_code(publish):
        require_admin()
        sid = session["sid"]
        try:
            store.check_code_owner(sid)
            if request.form.get("confirm") != ("publish" if publish else "remove"):
                raise Refused("请先核对小程序码并确认操作。")
            if publish and (len(request.files) != 1 or len(request.files.getlist("image")) != 1):
                raise Refused("请仅选择一张小程序码。")
            image = normalize_code(request.files["image"]) if publish else None
            store.change_code(sid, request.form.get("previous"), image)
        except Refused:
            store.audit("mini_publish" if publish else "mini_remove", success=False, sid=sid)
            raise
        session["notice"] = ("小程序码已发布，请用微信核对下方预览。" if publish else "已移除正式小程序码。")
        return redirect(url_for("admin", view="mini-code"), 303)

    def verify_current(action, owner_only=False):
        sid = session["sid"]
        _, password_hash, revision = store.credentials(sid=sid, owner_only=owner_only)
        current = request.form.get("current_password", "")
        store.rate("admin-password", sid, 5, 900)
        if not password_min <= len(current) <= 256 or not check_password_hash(password_hash, current):
            store.audit(action, success=False, sid=sid)
            raise Refused("当前密码不正确。", 401)
        store.refund_attempt("admin-password", sid)
        return revision

    @app.post("/admin/credentials")
    def credentials():
        require_admin()
        username = request.form.get("username", "")
        password = request.form.get("new_password", "")
        validate_admin(username, password, password_min)
        if password != request.form.get("confirm_password"):
            raise Refused("两次输入的新密码不一致。")
        revision = verify_current("credentials")
        store.update_admin(session["sid"], revision, username,
                           generate_password_hash(password, method="pbkdf2:sha256:1000000"))
        session.clear()
        session["notice"] = "管理员账号或密码已更新，请重新登录。"
        return redirect(url_for("admin"), 303)

    @app.post("/admin/managers")
    def managers():
        require_admin()
        form, sid = request.form, session["sid"]
        action = form.get("action", "")
        if action not in ("add", "delete"):
            raise Refused("操作不支持。")
        revision = verify_current("admin_" + action, owner_only=True)
        if action == "add":
            username, password = form.get("username", ""), form.get("password", "")
            validate_admin(username, password, password_min)
            if password != form.get("confirm_password"):
                raise Refused("两次输入的密码不一致。")
            store.add_manager(sid, revision, username, generate_password_hash(password, method="pbkdf2:sha256:1000000"))
            notice = "已添加管理员，可使用独立账号和密码登录。"
        else:
            store.delete_manager(sid, revision, form.get("admin_id", type=int))
            notice = "已删除该管理员并撤销其全部会话。"
        return render_template("accounts.html", notice=notice, **store.overview(view="settings", sid=sid))

    @app.post("/admin/users")
    def users():
        require_admin()
        form, sid = request.form, session["sid"]
        action = form.get("action", "")
        if action == "search":
            return render_template("accounts.html", **store.overview(
                query=form.get("query", form.get("phone", "")), filter=form.get("filter", "all"),
                view=form.get("view", "accounts"), page=form.get("page", 1, type=int), sid=sid))
        if action == "authorize":
            phone = form.get("phone", "").strip()
            store.authorize(phone, form.get("note", ""), form.get("expires", ""), sid=sid)
            return render_template("accounts.html", **store.overview(phone, sid=sid), notice="授权已添加。")
        if action == "batch":
            phones = form.get("phones", "")
            added = store.batch(phones, form.get("note", ""), form.get("expires", ""), sid=sid)
            count = sum(1 for line in phones.splitlines() if line.strip())
            return render_template("accounts.html", **store.overview(sid=sid),
                                   notice=f"已添加 {added} 个授权，跳过 {count-added} 个重复号码。")
        if action not in MESSAGES:
            raise Refused("操作不支持。")
        uid = request.form.get("uid", type=int)
        did = request.form.get("device", type=int)
        if not uid or not 0 < uid < 2**63 or (did is not None and not 0 < did < 2**63):
            raise Refused("记录编号无效。")
        store.manage(uid, action, did, form.get("confirm", ""), note=form.get("note"),
                     expires=form.get("expires"), days=form.get("days"), sid=sid)
        devices = form.get("view") == "devices" and action in ("unbind", "logout")
        if devices:
            data = store.overview(view="devices", sid=sid)
        else:
            data = store.overview(uid=None if action == "delete" else uid, sid=sid)
        return render_template("accounts.html", notice=MESSAGES[action], **data)

    return app


def configure(args):
    if args.command == "init":
        if CONFIG.exists():
            raise SystemExit("配置已存在，初始化不会覆盖。")
        check_origin(args.origin)
        config = {"origin": args.origin, "key": Fernet.generate_key().decode("ascii")}
    else:
        config = json.loads(CONFIG.read_text("utf-8"))
    if args.password_file:
        path = Path(args.password_file)
        if os.name == "posix" and (path.stat().st_mode & 0o077 or path.stat().st_uid != os.geteuid()):
            raise SystemExit("口令文件须归当前用户所有且权限为 0600 或 0400。")
        password = path.read_text("utf-8").rstrip("\r\n")
    else:
        password = getpass("请输入管理员密码（12 至 128 个字符） ")
        if password != getpass("请再次输入 "):
            raise SystemExit("两次输入不一致。")
    try:
        validate_admin(args.username, password)
    except Refused as exc:
        raise SystemExit(str(exc)) from None
    config["username"] = args.username
    config["admin_hash"] = generate_password_hash(password, method="pbkdf2:sha256:1000000")
    target = CONFIG if args.command == "init" else CONFIG.with_suffix(".new")
    with os.fdopen(os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as out:
        json.dump(config, out)
    if target != CONFIG:
        target.replace(CONFIG)
    print("配置已保存。请重启服务以应用配置。")


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    setup = commands.add_parser("init")
    setup.add_argument("--origin", required=True)
    for command in (setup, commands.add_parser("passwd")):
        command.add_argument("--username", default="admin")
        command.add_argument("--password-file")
    commands.add_parser("serve")
    args = parser.parse_args()
    if args.command == "serve":
        from waitress import serve
        # Waitress has no access logger by default. Suppress parser diagnostics too,
        # since malformed request lines could contain personal data.
        logging.getLogger("waitress").setLevel(logging.CRITICAL)
        serve(create_app(json.loads(CONFIG.read_text("utf-8")), DATABASE),
              host="127.0.0.1", port=8787, threads=6, connection_limit=100, channel_timeout=30,
              max_request_body_size=MAX_REQUEST + 1, expose_tracebacks=False,
              trusted_proxy="127.0.0.1", trusted_proxy_count=1,
              trusted_proxy_headers={"x-forwarded-for", "x-forwarded-proto"})
    else:
        configure(args)
