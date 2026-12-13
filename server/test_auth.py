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

from app import create_app
from storage import TOKEN_TTL, CODE_TTL, ADMIN_TTL, Refused

ORIGIN = "https://example.test"
PHONE = "13900000000"
USERNAME = "nurse.admin-01"
# Unit tests avoid spending seconds on each password derivation.
PASSWORD = Fernet.generate_key().decode()
CONFIG = {"origin": ORIGIN, "key": Fernet.generate_key().decode(), "username": USERNAME,
          "admin_hash": generate_password_hash(PASSWORD, method="pbkdf2:sha256:500")}


class AuthTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db = Path(self.tmp.name) / "test.db"
        self.app = create_app(dict(CONFIG), self.db)
        self.client = self.app.test_client()
        self.store = self.app.extensions["auth_store"]
        self.store.authorize(PHONE)
        self.uid = self.store.overview()["accounts"][0]["id"]

    def login(self, code, number=1, platform="windows", client=None):
        return (client or self.client).post("/api/login", base_url=ORIGIN, json={
            "phone": PHONE, "code": code, "deviceId": f"{number:032x}",
            "deviceName": f"演示设备{number}", "platform": platform,
        })

    def status(self, token, number=1, logout=False):
        return self.client.post("/api/logout" if logout else "/api/session", base_url=ORIGIN,
                                headers={"Authorization": f"Bearer {token}"},
                                json={"deviceId": f"{number:032x}"})

    def code(self):
        return self.store.manage(self.uid, "issue")

    def admin(self, path="/admin", **params):
        if params:
            return self.client.post(path, base_url=ORIGIN, data=params)
        return self.client.get(path, base_url=ORIGIN)

    def csrf(self, client=None):
        html = (client or self.client).get("/admin", base_url=ORIGIN)
        self.assertEqual(html.status_code, 200)
        return re.search(r'<input\b(?=[^>]*\bname="csrf")[^>]*\bvalue="([^"]+)"', html.text)[1]

    def signin(self, client=None, username=USERNAME, password=PASSWORD, expected=303):
        client = client or self.client
        response = client.post("/admin/login", base_url=ORIGIN, headers={"Origin": ORIGIN},
                               data={"csrf": self.csrf(client), "username": username, "password": password})
        self.assertEqual(response.status_code, expected)
        return response

    def users(self, action, expected=200, **fields):
        response = self.admin("/admin/users", csrf=self.csrf(), action=action, **fields)
        self.assertEqual(response.status_code, expected, action)
        return response.text

    def test_lifecycle(self):
        first = self.code()
        token = self.login(first).json["token"]
        self.assertEqual(self.status(token).json["phone"], PHONE)
        self.assertEqual(self.status(token, 2).status_code, 401)
        self.assertEqual(self.login(first).status_code, 401)
        token2 = self.login(self.code()).json["token"]
        self.assertEqual(self.status(token).status_code, 401)
        self.assertEqual(self.status(token2, logout=True).json, {"ok": True})
        self.assertEqual(self.status(token2).status_code, 401)
        self.assertEqual(len(self.store.overview()["accounts"][0]["devices"]), 1)
        contents = self.db.read_bytes()
        for private in (PHONE, "演示设备", token, first):
            self.assertFalse(private.encode() in contents, "Plaintext credential or device data in database")

    def test_two_slots_and_unbind(self):
        win = self.login(self.code()).json["token"]
        android = self.login(self.code(), 2, "android").json["token"]
        unused = self.code()
        self.assertEqual(self.login(unused, 3).status_code, 409)
        self.assertEqual(self.login(unused, 1, "android").status_code, 409)
        self.store.manage(self.uid, "logout", 1)
        self.assertEqual(self.status(win).status_code, 401)
        self.assertEqual(self.login(unused, 3).status_code, 409)
        self.store.manage(self.uid, "unbind", 2)
        self.assertEqual(self.status(android, 2).status_code, 401)
        self.assertEqual(self.login(unused, 3).status_code, 200)
        self.assertEqual(self.login(self.code()).status_code, 200)
        self.store.manage(self.uid, "logout_all")
        self.assertEqual(self.store.overview()["totals"]["sessions"], 0)

    def test_concurrent_final_slot_and_replay(self):
        self.login(self.code())
        code = self.code()
        gate = Barrier(8)

        def enter(idx):
            client = self.app.test_client()
            gate.wait(timeout=5)
            return self.login(code, idx, "android", client=client).status_code

        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(enter, range(2, 10)))
        self.assertCountEqual(results, [200] + [401] * 7)
        self.assertEqual(len(self.store.overview()["accounts"][0]["devices"]), 2)
        self.assertEqual(self.login(self.code(), 10).status_code, 409)
        self.assertEqual(self.login(self.code(), 11).status_code, 409)

    def test_expiry_and_revocation(self):
        code = self.code()
        second = self.code()
        self.assertEqual(self.login(code).status_code, 401)
        self.store.manage(self.uid, "revoke")
        self.assertEqual(self.login(second).status_code, 401)
        with patch("storage.time.time", return_value=2_000_000_000) as clock:
            code = self.code()
            clock.return_value += CODE_TTL
            self.assertEqual(self.login(code).status_code, 401)
            token = self.login(self.code()).json["token"]
            clock.return_value += TOKEN_TTL
            self.assertEqual(self.status(token).status_code, 401)
        token = self.login(self.code()).json["token"]
        code = self.code()
        self.store.manage(self.uid, "disable")
        self.assertEqual(self.status(token).status_code, 401)
        self.store.manage(self.uid, "enable")
        self.assertEqual(self.status(token).status_code, 401)
        self.assertEqual(self.login(code).status_code, 401)
        self.store.manage(self.uid, "delete", confirm=PHONE[-4:])
        self.assertEqual(self.store.overview()["accounts"], [])

    def test_bad_code_lock_and_restart(self):
        real = self.code()
        wrong = "00000000" if real != "00000000" else "99999999"
        for _ in range(4):
            self.assertEqual(self.login(wrong).status_code, 401)
        self.assertEqual(self.login(wrong).status_code, 429)
        fresh = create_app(dict(CONFIG), self.db).test_client()
        self.assertEqual(self.login(real, client=fresh).status_code, 429)
        self.assertEqual(self.store.overview(filter="locked")["matched"], 1)
        self.store.manage(self.uid, "unlock")
        self.assertEqual(self.store.overview(filter="locked")["matched"], 0)
        self.assertEqual(self.login(real).status_code, 401)
        with patch("storage.secrets.randbelow", return_value=47):
            self.assertEqual(self.code(), "00000047")
        self.assertEqual(self.login("00000047").status_code, 200)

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
        self.assertEqual(self.admin("/admin/users", action="issue", uid=self.uid, csrf=old).status_code, 403)
        data = self.admin("/admin/users", action="issue", uid=self.uid, csrf=csrf)
        self.assertEqual(data.headers["Cache-Control"], "no-store")
        otp = re.search(r'<output\b[^>]*\bid="code"[^>]*>\s*([0-9]{8})\s*</output>', data.text)[1]
        self.assertFalse(otp in self.admin().text)
        self.assertEqual(self.login(otp).status_code, 200)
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
        token = self.login(self.code()).json["token"]
        csrf = self.csrf()
        for view in ("accounts", "devices", "logs", "settings"):
            response = self.admin("/admin?view=" + view)
            self.assertIn('name="password"', response.text)
            self.assertNotIn(PHONE, response.text)
        for action in ("authorize", "batch", "update", "extend", "issue", "delete", "unbind"):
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
        self.users("issue", 400, uid=-1)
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
            "csrf": old_csrf, "action": "issue", "uid": self.uid}).status_code, 401)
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

    def test_migrate_existing_accounts(self):
        token = self.login(self.code()).json["token"]
        # Reproduce the account columns before notes and expiration were introduced.
        with self.store.connection(True) as db:
            db.execute("ALTER TABLE accounts DROP COLUMN note_enc")
            db.execute("ALTER TABLE accounts DROP COLUMN expires_at")
        app = create_app(dict(CONFIG), self.db)
        migrated = app.extensions["auth_store"].overview()["accounts"][0]
        self.assertEqual((migrated["phone"], migrated["expires"], migrated["note"]), (PHONE, "", ""))
        self.assertEqual(len(migrated["devices"]), 1)
        self.client = app.test_client()
        self.assertEqual(self.status(token).status_code, 200)

    def test_batch_update_and_search(self):
        self.signin()
        first, second = "13800000001", "13800000002"
        self.users("batch", 400, phones=first + "\ninvalid")
        self.users("batch", 400, phones="\n".join(f"136{i:08d}" for i in range(101)))
        self.assertEqual(self.store.overview()["totals"]["total"], 1)
        note = "护理一组<script>demo</script>"
        self.users("batch", phones="\r\n".join([PHONE, first, first, second]), note=note, expires="2099-12-31")
        self.assertEqual(self.store.overview()["totals"]["total"], 3)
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
        token = self.login(self.code()).json["token"]
        pending = self.code()
        self.store.manage(self.uid, "update", expires="2001-02-03")
        self.assertEqual(self.store.overview()["totals"]["sessions"], 0)
        self.store.manage(self.uid, "update", expires="")
        self.assertEqual(self.status(token).status_code, 401)
        self.assertEqual(self.login(pending).status_code, 401)
        self.assertEqual(self.login(self.code()).status_code, 200)

    def test_beijing_expiration_and_renewal(self):
        end = datetime(2032, 1, 31, 23, 59, 59, tzinfo=timezone(timedelta(hours=8)))
        with patch("storage.time.time", return_value=int(end.timestamp())) as clock:
            self.store.manage(self.uid, "update", note="", expires="2032-01-31")
            self.assertEqual(self.store.overview(filter="expiring")["matched"], 1)
            token = self.login(self.code()).json["token"]
            pending = self.code()
            self.assertEqual(self.status(token).status_code, 200)
            clock.return_value += 1
            self.assertEqual(self.status(token).status_code, 401)
            expired = self.store.overview(filter="expired")
            self.assertEqual(expired["matched"], 1)
            self.assertTrue(expired["accounts"][0]["expired"])
            self.assertEqual(expired["totals"]["sessions"], 0)
            self.assertEqual(expired["totals"]["enabled"], 0)
            with self.assertRaises(Refused):
                self.code()
            self.store.manage(self.uid, "extend", days=1)
            renewed = self.store.overview(filter="enabled")["accounts"][0]
            self.assertEqual(renewed["expires"], "2032-02-02")
            self.assertEqual(self.login(pending, 2).status_code, 401)
            self.assertEqual(self.status(token).status_code, 401)
            self.assertEqual(self.login(self.code()).status_code, 200)

    def test_dashboard_devices_and_filters(self):
        self.signin()
        self.login(self.code())
        android = self.login(self.code(), 2, "android").json["token"]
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
        code = self.code()
        token = self.login(code).json["token"]
        self.assertEqual(self.login(code).status_code, 401)
        self.users("disable", uid=self.uid)
        logs = self.store.overview(view="logs")["logs"]
        self.assertTrue(any(row["success"] for row in logs))
        self.assertTrue(any(not row["success"] for row in logs))
        self.assertTrue(any(row["phone"] == PHONE[:3] + "****" + PHONE[-4:] for row in logs))
        html = self.admin("/admin?view=logs")
        self.assertEqual(html.status_code, 200)
        self.assertEqual(html.headers["Cache-Control"], "no-store")
        for private in (PHONE, code, token, PASSWORD, CONFIG["key"], CONFIG["admin_hash"]):
            self.assertFalse(private in str(logs) or private in html.text)

    def test_limits(self):
        csrf = self.csrf()
        for _ in range(5):
            self.assertEqual(self.admin("/admin/login", csrf=csrf, username=USERNAME, password="wrong").status_code, 401)
        self.assertEqual(self.admin("/admin/login", csrf=csrf, username=USERNAME, password=PASSWORD).status_code, 429)
        for _ in range(12):
            self.assertEqual(self.login("00123456").status_code, 401)
        self.assertEqual(self.login("00123456").status_code, 429)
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
        self.assertEqual(self.login("１２３４５６７８").status_code, 400)
        self.assertEqual(self.login("00000000", platform="other").status_code, 400)


if __name__ == "__main__":
    unittest.main()
