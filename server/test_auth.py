"""All tests are local, use temporary files and synthetic identifiers."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
import re
import tempfile
from threading import Barrier
import unittest
from unittest.mock import patch

from cryptography.fernet import Fernet
from werkzeug.security import generate_password_hash

from app import WEB_COOKIE, create_app, require_web_session
from storage import TOKEN_TTL, ADMIN_TTL, Refused

ORIGIN = "https://example.test"
PHONE = "13900000000"
USERNAME = "nurse.admin-01"
# Unit tests avoid spending seconds on each password derivation.
PASSWORD = Fernet.generate_key().decode()
CONFIG = {"origin": ORIGIN, "key": Fernet.generate_key().decode(), "username": USERNAME,
          "admin_hash": generate_password_hash(PASSWORD, method="pbkdf2:sha256:500")}


class AuthFixture(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db = Path(self.tmp.name) / "test.db"
        self.app = create_app(dict(CONFIG), self.db)
        self.client = self.app.test_client()
        self.store = self.app.extensions["auth_store"]
        self.store.authorize(PHONE)
        self.uid = self.store.overview()["accounts"][0]["id"]

    def login(self, number=1, platform="windows", client=None, phone=PHONE, **extra):
        return (client or self.client).post("/api/login", base_url=ORIGIN, json={
            "phone": phone, "deviceId": f"{number:032x}",
            "deviceName": f"演示设备{number}", "platform": platform, **extra,
        })

    def status(self, token, number=1, logout=False):
        return self.client.post("/api/logout" if logout else "/api/session", base_url=ORIGIN,
                                headers={"Authorization": f"Bearer {token}"},
                                json={"deviceId": f"{number:032x}"})

    def web(self, action, number=1, client=None, **extra):
        body = {"deviceId": f"{number:032x}"}
        if action == "login":
            body.update(phone=PHONE, deviceName="演示浏览器")
        return (client or self.client).post("/api/web/" + action, base_url=ORIGIN,
                                            headers={"Origin": ORIGIN}, json=body | extra)

    def admin(self, path="/admin", **params):
        if params:
            return self.client.post(path, base_url=ORIGIN, data=params)
        return self.client.get(path, base_url=ORIGIN)

    def csrf(self, client=None, origin=ORIGIN):
        html = (client or self.client).get("/admin", base_url=origin)
        self.assertEqual(html.status_code, 200)
        return re.search(r'<input\b(?=[^>]*\bname="csrf")[^>]*\bvalue="([^"]+)"', html.text)[1]

    def signin(self, client=None, username=USERNAME, password=PASSWORD, expected=303, origin=ORIGIN):
        client = client or self.client
        response = client.post("/admin/login", base_url=origin, headers={"Origin": origin},
                               data={"csrf": self.csrf(client, origin), "username": username, "password": password})
        self.assertEqual(response.status_code, expected)
        return response

    def users(self, action, expected=200, **fields):
        response = self.admin("/admin/users", csrf=self.csrf(), action=action, **fields)
        self.assertEqual(response.status_code, expected, action)
        return response.text

    def add_manager(self, name):
        password = Fernet.generate_key().decode()
        response = self.admin("/admin/managers", action="add", username=name, password=password,
                              confirm_password=password, current_password=PASSWORD, csrf=self.csrf())
        self.assertEqual(response.status_code, 200)
        admins = self.store.overview(view="settings")["admins"]
        record = next(row for row in admins if row["username"] == name)
        self.assertFalse(record["is_owner"])
        self.assertFalse(password in response.text or password.encode() in self.db.read_bytes())
        return record["id"], password


class AuthTests(AuthFixture):
    def test_lifecycle(self):
        response = self.login()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.json), {"phone", "token", "expiresAt", "miniCodeSha"})
        self.assertEqual(response.json["miniCodeSha"], "")
        token = response.json["token"]
        self.assertEqual(self.status(token).json["phone"], PHONE)
        self.assertEqual(self.status(token, 2).status_code, 401)
        token2 = self.login().json["token"]
        self.assertEqual(self.status(token).status_code, 401)
        self.assertEqual(self.status(token2, logout=True).json, {"ok": True})
        self.assertEqual(self.status(token2).status_code, 401)
        self.assertEqual(len(self.store.overview()["accounts"][0]["devices"]), 1)
        contents = self.db.read_bytes()
        for private in (PHONE, "演示设备", token, token2):
            self.assertFalse(private.encode() in contents, "Plaintext credential or device data in database")

    def test_two_slots_and_unbind(self):
        win = self.login().json["token"]
        android = self.login(2, "android").json["token"]
        self.assertEqual(self.login(3).status_code, 409)
        self.assertEqual(self.login(1, "android").status_code, 409)
        self.assertEqual(self.status(win).status_code, 200)
        self.store.manage(self.uid, "logout", 1)
        self.assertEqual(self.status(win).status_code, 401)
        self.assertEqual(self.login(3).status_code, 409)
        self.store.manage(self.uid, "unbind", 2)
        self.assertEqual(self.status(android, 2).status_code, 401)
        replacement = self.login(3).json["token"]
        renewed = self.login().json["token"]
        self.store.manage(self.uid, "logout_all")
        self.assertEqual(self.status(replacement, 3).status_code, 401)
        self.assertEqual(self.status(renewed).status_code, 401)
        self.assertEqual(self.store.overview()["totals"]["sessions"], 0)

    def test_web_cookie_and_proxy(self):
        self.app.post("/proxy-test")(require_web_session)

        def proxy(**headers):
            return self.client.post("/proxy-test", base_url=ORIGIN, headers=headers, json={})

        good = {"Origin": ORIGIN, "X-Nurse-Device": f"{1:032x}"}
        self.assertEqual(proxy(**good).status_code, 401)
        login = self.web("login")
        self.assertEqual(login.status_code, 200)
        self.assertEqual(set(login.json), {"phone", "expiresAt", "miniCodeSha"})
        self.assertEqual(login.json["miniCodeSha"], "")
        self.assertEqual(login.json["phone"], PHONE)
        self.assertEqual(login.headers["Cache-Control"], "no-store")
        self.assertEqual(WEB_COOKIE, "__Host-nurse-web")
        cookie = self.client.get_cookie(WEB_COOKIE, domain="example.test")
        self.assertTrue(cookie.secure and cookie.http_only and cookie.origin_only)
        self.assertEqual((cookie.path, cookie.same_site, cookie.max_age), ("/", "Strict", TOKEN_TTL))
        self.assertNotIn(cookie.value, login.text)
        self.assertEqual(self.web("session").json, login.json)
        self.assertEqual(self.web("session", 2).status_code, 401)
        self.assertEqual(proxy(**good).json, login.json)
        self.assertEqual(proxy(Origin=ORIGIN).status_code, 401)
        self.assertEqual(proxy(**(good | {"X-Nurse-Device": f"{2:032x}"})).status_code, 401)
        self.assertEqual(proxy(**(good | {"Origin": "https://other.test"})).status_code, 403)
        self.assertEqual(self.status(cookie.value).status_code, 401)
        self.assertEqual(self.web("logout").json, {"ok": True})
        self.assertIsNone(self.client.get_cookie(WEB_COOKIE, domain="example.test"))
        self.client.set_cookie(WEB_COOKIE, cookie.value, domain="example.test")
        self.assertEqual(self.web("session").status_code, 401)
        self.assertEqual(proxy(**good).status_code, 401)
        self.assertEqual(self.store.overview()["totals"]["web"], 1)
        self.assertEqual(self.store.overview()["totals"]["sessions"], 0)
        self.assertNotIn(cookie.value.encode(), self.db.read_bytes())

    def test_web_request_boundary(self):
        body = dict(phone=PHONE, deviceName="演示浏览器", deviceId=f"{1:032x}")
        for path in ("/api/web/login", "/api/web/session", "/api/web/logout"):
            for headers in ({}, {"Origin": "null"}, {"Origin": "https://other.test"}):
                self.assertEqual(self.client.post(path, base_url=ORIGIN, headers=headers, json=body).status_code, 403)
            self.assertEqual(self.client.post(path, base_url=ORIGIN, headers={"Origin": ORIGIN},
                                              data=body).status_code, 415)
            self.assertEqual(self.client.post(path, base_url=ORIGIN, headers={"Origin": ORIGIN},
                                              json=[]).status_code, 400)
            self.assertEqual(self.client.get(path, base_url=ORIGIN).status_code, 405)
        self.assertEqual(self.login(platform="web").status_code, 400)
        native = self.login().json["token"]
        self.client.set_cookie(WEB_COOKIE, native, domain="example.test")
        self.assertEqual(self.web("session").status_code, 401)
        self.assertEqual(self.web("logout").status_code, 401)
        self.assertEqual(self.status(native).status_code, 200)
        self.assertEqual(self.web("login", platform="windows").status_code, 409)
        self.assertEqual(self.web("login", 2, platform="windows").status_code, 200)
        self.assertEqual(self.store.overview()["totals"]["web"], 1)

    def test_three_platforms_shared_slots(self):
        self.signin()
        self.assertEqual(self.login().status_code, 200)
        self.assertEqual(self.web("login", 2).status_code, 200)
        self.assertEqual(self.web("login", 2).status_code, 200)
        self.assertEqual(self.login(3, "android").status_code, 409)
        self.assertEqual(self.web("login", 3).status_code, 409)
        self.assertEqual(self.web("session", 2).status_code, 200)
        devices = self.store.overview(view="devices")
        self.assertEqual(devices["totals"]["full"], 1)
        self.assertEqual(devices["totals"]["web"], 1)
        browser = next(d for d in devices["devices"] if d["platform"] == "web")
        self.assertIn("网页端", self.admin("/admin?view=devices").text)
        self.assertIn("网页端", self.admin("/admin?view=logs").text)
        self.assertIn("演示浏览器", self.admin().text)
        self.users("unbind", uid=self.uid, device=browser["id"])
        self.assertEqual(self.web("session", 2).status_code, 401)
        self.assertEqual(self.login(3, "android").status_code, 200)
        self.assertEqual(self.web("login", 2).status_code, 409)

    def test_web_deadline_and_revocation(self):
        self.store.manage(self.uid, "update", expires="2032-01-31")
        end = datetime(2032, 2, 1, tzinfo=timezone(timedelta(hours=8)))
        with patch("storage.time.time", return_value=int(end.timestamp()) - 60) as now:
            response = self.web("login")
            self.assertEqual(response.json["expiresAt"], int(end.timestamp()))
            self.assertEqual(self.web("session").status_code, 200)
            now.return_value += 60
            self.assertEqual(self.web("session").status_code, 401)
            self.assertEqual(self.web("login").status_code, 401)
            self.store.manage(self.uid, "extend", days=1)
            self.assertEqual(self.web("session").status_code, 401)
            self.assertEqual(self.web("login").status_code, 200)
            self.store.manage(self.uid, "disable")
            self.assertEqual(self.web("session").status_code, 401)
            self.assertEqual(self.web("login").status_code, 401)

    def test_concurrent_final_slot(self):
        self.assertEqual(self.login().status_code, 200)
        gate = Barrier(8)

        def enter(idx):
            client = self.app.test_client()
            gate.wait(timeout=5)
            if idx % 2 == 0:
                return self.web("login", idx, client=client).status_code
            return self.login(idx, "android", client=client).status_code

        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(enter, range(2, 10)))
        self.assertCountEqual(results, [200] + [409] * 7)
        self.assertEqual(len(self.store.overview()["accounts"][0]["devices"]), 2)
        self.assertEqual(self.login(10).status_code, 409)
        self.assertEqual(self.login(11).status_code, 409)

    def test_expiry_and_revocation(self):
        with patch("storage.time.time", return_value=2_000_000_000) as clock:
            token = self.login().json["token"]
            clock.return_value += TOKEN_TTL
            self.assertEqual(self.status(token).status_code, 401)
        token = self.login().json["token"]
        self.store.manage(self.uid, "disable")
        self.assertEqual(self.status(token).status_code, 401)
        self.assertEqual(self.login().status_code, 401)
        self.store.manage(self.uid, "enable")
        self.assertEqual(self.status(token).status_code, 401)
        renewed = self.login().json["token"]
        self.store.manage(self.uid, "delete", confirm=PHONE[-4:])
        self.assertEqual(self.status(renewed).status_code, 401)
        self.assertEqual(self.login().status_code, 401)
        self.assertEqual(self.store.overview()["accounts"], [])

    def test_phone_authorization_and_restart(self):
        unknown = "13800000004"
        denied = self.login(phone=unknown)
        self.assertEqual(denied.status_code, 401)
        self.assertEqual(set(denied.json), {"error"})
        self.assertNotIn(unknown, denied.json["error"])
        self.signin()
        self.users("authorize", phone=unknown)
        fresh = create_app(dict(CONFIG), self.db).test_client()
        self.assertEqual(self.login(phone=unknown, client=fresh).status_code, 200)
        self.store.manage(self.uid, "disable")
        disabled = self.login()
        self.store.manage(self.uid, "enable")
        self.store.manage(self.uid, "update", expires="2001-01-01")
        expired = self.login()
        for response in (disabled, expired):
            self.assertEqual(response.status_code, 401)
            self.assertEqual(response.json, denied.json)
        self.assertEqual(self.store.overview(PHONE)["accounts"][0]["devices"], [])

    def test_admin_and_csrf(self):
        self.assertEqual(self.admin().headers["Referrer-Policy"], "same-origin")
        csrf = self.csrf()
        self.assertEqual(self.admin("/admin/users", csrf=csrf, action="search").status_code, 401)
        self.assertEqual(self.admin("/admin/login", username=USERNAME, password=PASSWORD).status_code, 403)
        self.assertEqual(self.client.post("/admin/login", base_url=ORIGIN, headers={"Origin":"https://other.test"},
                                          data={"csrf": csrf, "username": USERNAME, "password": PASSWORD}).status_code, 403)
        signin = self.signin()
        cookie = signin.headers["Set-Cookie"]
        for value in ["Secure", "HttpOnly", "SameSite=Strict"]:
            self.assertIn(value, cookie)
        self.assertNotIn(PHONE, cookie)
        old = csrf
        csrf = self.csrf()
        self.assertNotEqual(old, csrf)
        self.assertEqual(self.admin("/admin/users", action="disable", uid=self.uid, csrf=old).status_code, 403)
        data = self.admin("/admin/users", action="search", phone=PHONE, csrf=csrf)
        self.assertEqual(data.headers["Cache-Control"], "no-store")
        for obsolete in ('value="issue"', 'value="unlock"', 'value="revoke"', 'value="locked"'):
            self.assertNotIn(obsolete, data.text)
        self.assertEqual(self.login().status_code, 200)
        self.assertIn("演示设备1", self.admin("/admin?view=devices").text)
        self.assertEqual(self.admin("/admin/users", action="disable", uid=self.uid, csrf=csrf).status_code, 200)
        self.assertEqual(self.admin("/admin/users", action="search", phone=PHONE, csrf=csrf).status_code, 200)
        self.assertEqual(self.admin("/admin/users", action="authorize", phone="13800000000", csrf=csrf).status_code, 200)
        self.assertEqual(self.admin("/admin/users", action="delete", uid=self.uid, csrf=csrf).status_code, 400)
        self.assertEqual(self.admin("/admin/logout", csrf=csrf).status_code, 303)
        self.assertNotIn(PHONE.encode(), self.admin().data)
        self.client.set_cookie("__Host-nurse-admin", cookie.split(";",1)[0].split("=",1)[1],domain="example.test")
        self.assertNotIn(PHONE.encode(), self.admin().data)

    def test_admin_boundary(self):
        token = self.login().json["token"]
        csrf = self.csrf()
        for view in ("accounts", "devices", "logs", "settings"):
            response = self.admin("/admin?view=" + view)
            self.assertIn('name="password"', response.text)
            self.assertNotIn(PHONE, response.text)
        for action in ("authorize", "batch", "update", "extend", "disable", "delete", "unbind"):
            response = self.client.post("/admin/users", base_url=ORIGIN,
                                        headers={"Authorization": "Bearer " + token},
                                        data={"csrf": csrf, "action": action, "uid": self.uid})
            self.assertEqual(response.status_code, 401, action)
        self.assertEqual(self.admin("/admin/credentials", csrf=csrf).status_code, 401)
        self.signin(username="other_admin", expected=401)
        self.signin(password=Fernet.generate_key().decode(), expected=401)
        self.signin()
        self.assertEqual(self.admin("/admin/credentials", username="other").status_code, 403)
        for action in ("batch", "update", "extend"):
            self.assertEqual(self.admin("/admin/users", action=action, csrf=csrf).status_code, 403)
        self.assertEqual(self.status(token).status_code, 200)

    def test_admin_input_constraints(self):
        self.signin()
        self.users("search", 400, filter="unknown")
        self.users("search", 400, view="unknown")
        self.users("update", 400, uid=2**63)
        self.users("disable", 400, uid=-1)
        for action in ("issue", "unlock", "revoke"):
            self.users(action, 400, uid=self.uid)
        self.users("batch", 413, phones=" " * 17000)
        self.users("authorize", 409, phone=PHONE)
        self.users("extend", 409, uid=self.uid, days=10)
        self.assertEqual(self.store.overview()["totals"]["total"], 1)

    def test_change_credentials_and_restart(self):
        self.signin()
        self.assertIn('name="current_password"', self.admin("/admin?view=settings").text)
        other = self.app.test_client()
        self.signin(other)
        old_csrf = self.csrf(other)
        new = Fernet.generate_key().decode()
        fields = dict(username="manager_2", current_password=PASSWORD, new_password=new,
                      confirm_password=new, csrf=self.csrf())

        def change(**overrides):
            return self.admin("/admin/credentials", **(fields | overrides)).status_code

        self.assertEqual(change(current_password=Fernet.generate_key().decode()), 401)
        for bad_name in ("ab", "a"*33, "x y", "<b>", "中文名"):
            self.assertEqual(change(username=bad_name), 400)
        for length in (11, 129):
            self.assertEqual(change(new_password="x"*length, confirm_password="x"*length), 400)
        self.assertEqual(change(confirm_password="different"), 400)
        self.assertEqual(change(), 303)
        self.assertIn('name="password"', self.admin().text)
        self.assertEqual(other.post("/admin/users", base_url=ORIGIN, data={
            "csrf": old_csrf, "action": "disable", "uid": self.uid}).status_code, 401)
        fresh = create_app(dict(CONFIG), self.db).test_client()
        self.signin(fresh, expected=401)
        self.signin(fresh, "manager_2", new)
        self.assertIn(PHONE, fresh.get("/admin?view=accounts", base_url=ORIGIN).text)
        self.assertFalse(new.encode() in self.db.read_bytes())

    def test_credential_change_throttle(self):
        self.signin()
        replacement = Fernet.generate_key().decode()
        fields = dict(username=USERNAME, current_password=Fernet.generate_key().decode(),
                      new_password=replacement, confirm_password=replacement, csrf=self.csrf())
        for _ in range(5):
            self.assertEqual(self.admin("/admin/credentials", **fields).status_code, 401)
        fields["current_password"] = PASSWORD
        self.assertEqual(self.admin("/admin/credentials", **fields).status_code, 429)

    def test_manager_permission_and_removal(self):
        self.signin()
        name = "Ward.South"
        admin_id, password = self.add_manager(name)
        self.assertIn(name, self.admin("/admin?view=settings").text)
        manager = self.app.test_client()
        self.signin(manager, name.lower(), password, expected=401)
        self.signin(manager, name, password)
        settings = manager.get("/admin?view=settings", base_url=ORIGIN)
        self.assertIn(name, settings.text)
        self.assertNotIn('/admin/managers', settings.text)
        csrf = self.csrf(manager)
        for action in ("add", "delete"):
            result = manager.post("/admin/managers", base_url=ORIGIN, data={
                "action": action, "csrf": csrf, "admin_id": 1, "current_password": password,
                "username": "new_admin", "password": password, "confirm_password": password,
            })
            self.assertEqual(result.status_code, 403)
        form = {"action": "authorize", "csrf": csrf, "phone": "13800000009"}
        self.assertEqual(manager.post("/admin/users", base_url=ORIGIN, data=form).status_code, 200)
        self.assertEqual(self.login(phone=form["phone"]).status_code, 200)
        self.assertIn(form["phone"], manager.get("/admin?view=devices", base_url=ORIGIN).text)
        events = self.store.overview(view="logs")["logs"]
        self.assertTrue(any(row["actor"] == name and row["phone"] == "138****0009" for row in events))
        self.assertFalse(password in str(events))

        self.assertEqual(self.admin("/admin/managers", action="delete", admin_id=admin_id,
                                    csrf=self.csrf(), current_password=PASSWORD).status_code, 200)
        self.assertEqual(manager.post("/admin/users", base_url=ORIGIN, data=form).status_code, 401)
        self.signin(manager, name, password, expected=401)
        self.assertIn(USERNAME, self.admin("/admin?view=settings").text)
        self.assertEqual(self.login(phone=form["phone"]).status_code, 200)

    def test_manager_input_constraints(self):
        self.signin()
        csrf = self.csrf()
        password = Fernet.generate_key().decode()
        fields = dict(action="add", current_password=PASSWORD, username="Ward.South",
                      password=password, confirm_password=password)

        def add(**overrides):
            return self.admin("/admin/managers", **(fields | overrides)).status_code

        self.assertEqual(add(), 403)
        self.assertEqual(add(csrf=csrf, current_password=password), 401)
        self.assertEqual(add(csrf=csrf, username="ab"), 400)
        self.assertEqual(add(csrf=csrf, confirm_password="different"), 400)
        self.assertEqual(add(csrf=csrf, username=USERNAME.upper()), 409)
        self.assertEqual(self.admin("/admin/managers", action="delete", admin_id=1,
                                    csrf=csrf, current_password=PASSWORD).status_code, 400)
        self.assertEqual(len(self.store.overview(view="settings")["admins"]), 1)

    def test_manager_password_rotation_is_isolated(self):
        self.signin()
        name = "Ward.South"
        _, password = self.add_manager(name)
        manager, other = self.app.test_client(), self.app.test_client()
        self.signin(manager, name, password)
        self.signin(other, name, password)
        new = Fernet.generate_key().decode()
        fields = dict(csrf=self.csrf(manager), current_password=password,
                      username=USERNAME, new_password=new, confirm_password=new)
        self.assertEqual(manager.post("/admin/credentials", base_url=ORIGIN, data=fields).status_code, 409)
        fields["username"] = "Ward.North"
        self.assertEqual(manager.post("/admin/credentials", base_url=ORIGIN, data=fields).status_code, 303)
        for old in (manager, other):
            self.assertIn('name="password"', old.get("/admin", base_url=ORIGIN).text)
        self.assertIn(PHONE, self.admin().text)
        fresh = create_app(dict(CONFIG), self.db).test_client()
        self.signin(fresh, name, password, expected=401)
        self.signin(fresh, "Ward.North", new)
        self.assertNotIn('/admin/managers', fresh.get("/admin?view=settings", base_url=ORIGIN).text)

    def test_legacy_config_and_admin_reset(self):
        legacy = dict(CONFIG)
        del legacy["username"]
        path = Path(self.tmp.name) / "legacy.db"
        app = create_app(legacy, path)
        client = app.test_client()
        self.signin(client, "admin")
        store = app.extensions["auth_store"]
        store.authorize(PHONE)
        revision = store.credentials()[2]
        # Replacing the CLI bootstrap hash invalidates the active session and any in-flight login.
        new = Fernet.generate_key().decode()
        updated = dict(legacy, admin_hash=generate_password_hash(new, method="pbkdf2:sha256:500"))
        fresh = create_app(updated, path).test_client()
        self.assertIn('name="password"', client.get("/admin", base_url=ORIGIN).text)
        with self.assertRaises(Refused):
            store.start_admin(revision)
        self.signin(fresh, "admin", new)
        self.assertIn(PHONE, fresh.get("/admin", base_url=ORIGIN).text)

    def test_short_demo_password_only_on_explicit_loopback(self):
        password = Fernet.generate_key().decode()[:4]
        short_hash = generate_password_hash(password, method="pbkdf2:sha256:500")
        loopback = "https://127.0.0.1:18997"
        # No socket is opened. Each WSGI test client gets an independent config and database.
        for i, (origin, demo, expected) in enumerate([
            (ORIGIN, False, 401), (ORIGIN, True, 401), (loopback, False, 401), (loopback, True, 303)
        ]):
            config = dict(CONFIG, origin=origin, admin_hash=short_hash)
            app = create_app(config, Path(self.tmp.name) / f"demo{i}.db", local_demo=demo)
            self.signin(app.test_client(), password=password, expected=expected, origin=origin)

    def test_migrate_single_admin_preserves_account_and_session(self):
        _, password_hash, revision = self.store.credentials()
        self.store.update_admin(self.store.start_admin(), revision, "Existing.Owner", password_hash)
        sid = self.store.start_admin()
        with self.store.connection(True) as db:
            db.execute("""CREATE TABLE administrator AS
                          SELECT id,seed,revision,username_enc,password_enc FROM operators WHERE id=1""")
            db.execute("DROP TABLE operators")
            db.execute("ALTER TABLE admins DROP COLUMN admin_id")
            db.execute("ALTER TABLE audit DROP COLUMN actor_enc")
        app = create_app(dict(CONFIG), self.db)
        store = app.extensions["auth_store"]
        self.assertTrue(store.is_admin(sid))
        owner = store.overview(view="settings", sid=sid)
        self.assertTrue(owner["is_owner"])
        self.assertEqual(owner["username"], "Existing.Owner")
        self.assertEqual(len(owner["admins"]), 1)
        self.assertEqual(store.overview(view="logs", sid=sid)["logs"][0]["actor"], "—")
        self.signin(app.test_client(), "Existing.Owner")

    def test_migrate_existing_accounts(self):
        token = self.login().json["token"]
        # Restore the previous schema, including a nonzero legacy lockout on this account.
        with self.store.connection(True) as db:
            db.execute("ALTER TABLE accounts DROP COLUMN note_enc")
            db.execute("ALTER TABLE accounts DROP COLUMN expires_at")
            db.execute("ALTER TABLE accounts ADD COLUMN otp BLOB")
            db.execute("ALTER TABLE accounts ADD COLUMN otp_until INTEGER NOT NULL DEFAULT 0")
            db.execute("ALTER TABLE accounts ADD COLUMN failures INTEGER NOT NULL DEFAULT 0")
            db.execute("ALTER TABLE accounts ADD COLUMN locked_until INTEGER NOT NULL DEFAULT 0")
            db.execute("UPDATE accounts SET failures=5, locked_until=4000000000")
        app = create_app(dict(CONFIG), self.db)
        with self.store.connection() as db:
            columns = {row["name"] for row in db.execute("PRAGMA table_info(accounts)")}
            self.assertFalse(columns & {"otp", "otp_until", "failures", "locked_until"})
        migrated = app.extensions["auth_store"].overview()["accounts"][0]
        self.assertEqual((migrated["phone"], migrated["expires"], migrated["note"]), (PHONE, "", ""))
        self.assertEqual(len(migrated["devices"]), 1)
        self.client = app.test_client()
        self.assertEqual(self.status(token).status_code, 200)
        self.assertEqual(self.login().status_code, 200)

    def test_migrate_two_platform_database(self):
        win = self.login().json["token"]
        android = self.login(2, "android").json["token"]
        with self.store.connection(True) as db:
            # Recreate the two-platform CHECK used in the previous deployment.
            db.execute("ALTER TABLE devices RENAME TO new_devices")
            db.execute("""CREATE TABLE devices(
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              account INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
              slot INTEGER NOT NULL CHECK(slot IN (1,2)), fingerprint BLOB NOT NULL,
              platform TEXT NOT NULL CHECK(platform IN ('windows','android')),
              name_enc BLOB NOT NULL, bound INTEGER NOT NULL, seen INTEGER NOT NULL,
              token BLOB UNIQUE, expires INTEGER NOT NULL,
              UNIQUE(account,slot), UNIQUE(account,fingerprint))""")
            db.execute("INSERT INTO devices SELECT * FROM new_devices")
            db.execute("DROP TABLE new_devices")
            db.execute("UPDATE sqlite_sequence SET seq=55 WHERE name='devices'")
            original = db.execute("SELECT * FROM devices ORDER BY id").fetchall()
        for _ in range(2):
            self.app = create_app(dict(CONFIG), self.db)
            self.store = self.app.extensions["auth_store"]
            self.client = self.app.test_client()
            with self.store.connection() as db:
                self.assertTrue(db.execute("SELECT * FROM devices ORDER BY id").fetchall() == original)
                self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
            self.assertEqual(self.status(win).status_code, 200)
            self.assertEqual(self.status(android, 2).status_code, 200)
            self.assertEqual(self.web("login", 3).status_code, 409)
        self.store.manage(self.uid, "unbind", 2)
        self.assertEqual(self.web("login", 3).status_code, 200)
        browser = next(d for d in self.store.overview(view="devices")["devices"] if d["platform"] == "web")
        self.assertGreater(browser["id"], 55)
        self.assertEqual(self.status(android, 2).status_code, 401)
        self.assertEqual(self.status(win).status_code, 200)
        self.store.manage(self.uid, "delete", confirm=PHONE[-4:])
        self.assertEqual(self.store.overview()["totals"]["devices"], 0)

    def test_batch_update_and_search(self):
        self.signin()
        first, second = "13800000001", "13800000002"
        self.users("batch", 400, phones=first + "\ninvalid")
        self.users("batch", 400, phones="\n".join(f"136{i:08d}" for i in range(101)))
        self.assertEqual(self.store.overview()["totals"]["total"], 1)
        note = "护理一组<script>demo</script>"
        self.users("batch", phones="\r\n".join([PHONE, first, first, second]), note=note, expires="2099-12-31")
        self.assertEqual(self.store.overview()["totals"]["total"], 3)
        self.assertEqual(self.login(phone=first).status_code, 200)
        self.assertEqual(self.login(phone=second).status_code, 200)
        self.assertEqual(self.store.overview(PHONE)["accounts"][0]["note"], "")
        result = self.store.overview("护理一组")
        self.assertEqual({u["phone"] for u in result["accounts"]}, {first, second})
        self.assertTrue(all(u["expires"] == "2099-12-31" for u in result["accounts"]))
        self.assertEqual(self.store.overview("138000")["matched"], 2)
        page = self.users("search", query="护理一组", filter="enabled", view="accounts")
        self.assertIn(first, page)
        self.assertNotIn(PHONE, page)
        self.assertNotIn("<script>demo</script>", page)
        self.assertIn("&lt;script&gt;", page)
        self.users("update", 400, uid=self.uid, note="护"*81)
        self.users("update", 400, uid=self.uid, expires="2033-02-29")
        self.users("update", uid=self.uid, note="科室轮转", expires="2098-02-28")
        self.users("extend", 400, uid=self.uid, days=0)
        self.users("extend", 400, uid=self.uid, days=3651)
        self.users("extend", uid=self.uid, days=1)
        updated = self.store.overview(PHONE)["accounts"][0]
        self.assertEqual((updated["note"], updated["expires"]), ("科室轮转", "2098-03-01"))
        self.assertNotIn(note.encode(), self.db.read_bytes())

    def test_retroactive_expiration(self):
        token = self.login().json["token"]
        self.store.manage(self.uid, "update", expires="2001-02-03")
        self.assertEqual(self.store.overview()["totals"]["sessions"], 0)
        self.assertEqual(self.login().status_code, 401)
        self.store.manage(self.uid, "update", expires="")
        self.assertEqual(self.status(token).status_code, 401)
        self.assertEqual(self.login().status_code, 200)

    def test_beijing_expiration_and_renewal(self):
        end = datetime(2032, 1, 31, 23, 59, 59, tzinfo=timezone(timedelta(hours=8)))
        with patch("storage.time.time", return_value=int(end.timestamp())) as clock:
            self.store.manage(self.uid, "update", note="", expires="2032-01-31")
            self.assertEqual(self.store.overview(filter="expiring")["matched"], 1)
            login = self.login().json
            token = login["token"]
            self.assertEqual(login["expiresAt"], int(end.timestamp()) + 1)
            self.assertEqual(self.status(token).status_code, 200)
            clock.return_value += 1
            self.assertEqual(self.status(token).status_code, 401)
            expired = self.store.overview(filter="expired")
            self.assertEqual(expired["matched"], 1)
            self.assertTrue(expired["accounts"][0]["expired"])
            self.assertEqual(expired["totals"]["sessions"], 0)
            self.assertEqual(expired["totals"]["enabled"], 0)
            self.assertEqual(self.login().status_code, 401)
            self.store.manage(self.uid, "extend", days=1)
            renewed = self.store.overview(filter="enabled")["accounts"][0]
            self.assertEqual(renewed["expires"], "2032-02-02")
            self.assertEqual(self.status(token).status_code, 401)
            self.assertEqual(self.login().status_code, 200)

    def test_dashboard_devices_and_filters(self):
        self.signin()
        self.login()
        android = self.login(2, "android").json["token"]
        self.users("authorize", phone="13800000003", note="停用组", expires="")
        other = self.store.overview("停用组")["accounts"][0]["id"]
        self.users("disable", uid=other)
        data = self.store.overview(view="devices")
        for key, expected in dict(total=2, enabled=1, disabled=1, devices=2, full=1,
                                  sessions=2, windows=1, android=1).items():
            self.assertEqual(data["totals"][key], expected, key)
        for name, expected in (("full", self.uid), ("enabled", self.uid), ("disabled", other)):
            self.assertEqual([u["id"] for u in self.store.overview(filter=name)["accounts"]], [expected])
        device = next(d for d in data["devices"] if d["platform"] == "android")
        self.assertTrue(device["online"])
        self.assertEqual(device["uid"], self.uid)
        self.users("unbind", 404, uid=other, device=device["id"])
        self.assertEqual(self.status(android, 2).status_code, 200)
        self.users("logout", uid=self.uid, device=device["id"], view="devices")
        self.assertEqual(self.status(android, 2).status_code, 401)
        self.assertEqual(self.store.overview()["totals"]["sessions"], 1)
        self.users("unbind", uid=self.uid, device=device["id"])
        self.assertEqual(self.store.overview(filter="full")["matched"], 0)

    def test_filtered_pagination(self):
        self.signin()
        numbers = {f"137{i:08d}" for i in range(55)}
        self.users("batch", phones="\n".join(sorted(numbers)), note="培训班")
        first = self.store.overview(query="培训班", filter="enabled")
        self.assertTrue(first["more"])
        self.assertEqual(first["matched"], len(numbers))
        seen = []
        for page in range(1, first["pages"] + 1):
            current = self.store.overview(query="培训班", filter="enabled", page=page)
            seen.extend(u["phone"] for u in current["accounts"])
            self.assertEqual(current["more"], page < first["pages"])
        self.assertCountEqual(seen, numbers)

    def test_audit_and_secret_redaction(self):
        self.signin()
        token = self.login().json["token"]
        self.users("disable", uid=self.uid)
        self.assertEqual(self.login().status_code, 401)
        logs = self.store.overview(view="logs")["logs"]
        self.assertTrue(any(row["success"] for row in logs))
        self.assertTrue(any(not row["success"] for row in logs))
        self.assertTrue(any(row["phone"] == PHONE[:3] + "****" + PHONE[-4:] for row in logs))
        html = self.admin("/admin?view=logs")
        self.assertEqual(html.status_code, 200)
        self.assertEqual(html.headers["Cache-Control"], "no-store")
        for private in (PHONE, token, PASSWORD, CONFIG["key"], CONFIG["admin_hash"]):
            self.assertFalse(private in str(logs) or private in html.text)

    def test_limits(self):
        csrf = self.csrf()
        for _ in range(5):
            self.assertEqual(self.admin("/admin/login", csrf=csrf, username=USERNAME, password="wrong").status_code, 401)
        self.assertEqual(self.admin("/admin/login", csrf=csrf, username=USERNAME, password=PASSWORD).status_code, 429)
        for _ in range(12):
            self.assertEqual(self.login().status_code, 200)
        fresh = create_app(dict(CONFIG), self.db).test_client()
        self.assertEqual(self.login(client=fresh).status_code, 429)
        for n in range(17):
            self.assertEqual(self.login(phone=f"138{n:08d}").status_code, 401)
        self.assertEqual(self.login(phone="13700000000").status_code, 429)
        with patch("storage.time.time", return_value=2_000_000_000) as clock:
            sid = self.store.start_admin()
            clock.return_value += ADMIN_TTL
            self.assertFalse(self.store.is_admin(sid))

    def test_input_contract(self):
        self.assertEqual(self.client.get("/admin").status_code, 400)
        self.assertEqual(self.client.get("/api/login", base_url=ORIGIN).status_code, 405)
        self.assertEqual(self.client.post("/api/session", base_url=ORIGIN, json={}).status_code, 401)
        for value in [[], {}, 1234, {"phone": PHONE}, {"phone": []}]:
            response = self.client.post("/api/login", base_url=ORIGIN, json=value)
            self.assertEqual(response.status_code, 400)
            self.assertEqual(set(response.json), {"error"})
        self.assertEqual(self.login(phone="１３９００００００００").status_code, 400)
        self.assertEqual(self.login(platform="other").status_code, 400)
        self.assertEqual(self.login(deviceId="short").status_code, 400)
        self.assertEqual(self.login(deviceName="").status_code, 400)
        # An older client may still send the retired field. Only the phone grant matters.
        self.assertEqual(self.login(code="ignored").status_code, 200)
        self.assertEqual(self.login(phone="13800000005", code="ignored").status_code, 401)


if __name__ == "__main__":
    unittest.main()
