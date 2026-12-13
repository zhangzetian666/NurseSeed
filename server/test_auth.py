"""All tests are local, use temporary files and synthetic identifiers."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import re
import tempfile
from threading import Barrier
import unittest
from unittest.mock import patch

from cryptography.fernet import Fernet
from werkzeug.security import generate_password_hash

from app import create_app
from storage import TOKEN_TTL, CODE_TTL, ADMIN_TTL

ORIGIN = "https://example.test"
PHONE = "13900000000"
# Unit tests avoid spending seconds on each password derivation.
PASSWORD = Fernet.generate_key().decode()
CONFIG = {"origin": ORIGIN, "key": Fernet.generate_key().decode(),
          "admin_hash": generate_password_hash(PASSWORD, method="pbkdf2:sha256:500")}


class AuthTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db = Path(self.tmp.name) / "test.db"
        self.app = create_app(CONFIG, self.db)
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

    def csrf(self):
        html = self.admin()
        self.assertEqual(html.status_code, 200, html.get_data(as_text=True))
        return re.search('name="csrf" value="([^"]+)"', html.get_data(as_text=True))[1]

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
        self.assertNotIn(PHONE.encode(), self.db.read_bytes())
        self.assertNotIn("演示设备".encode(), self.db.read_bytes())
        self.assertNotIn(token.encode(), self.db.read_bytes())
        self.assertNotIn(first.encode(), self.db.read_bytes())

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
        fresh = create_app(CONFIG, self.db).test_client()
        self.assertEqual(self.login(real, client=fresh).status_code, 429)
        self.store.manage(self.uid, "unlock")
        self.assertEqual(self.login(real).status_code, 401)
        with patch("storage.secrets.randbelow", return_value=47):
            self.assertEqual(self.code(), "00000047")
        self.assertEqual(self.login("00000047").status_code, 200)

    def test_admin_and_csrf(self):
        self.assertEqual(self.admin().headers["Referrer-Policy"], "same-origin")
        csrf = self.csrf()
        self.assertEqual(self.admin("/admin/users", csrf=csrf, action="search").status_code, 401)
        self.assertEqual(self.admin("/admin/login", password=PASSWORD).status_code, 403)
        self.assertEqual(self.client.post("/admin/login", base_url=ORIGIN, headers={"Origin":"https://other.test"},
                                          data={"csrf":csrf,"password":PASSWORD}).status_code, 403)
        signin = self.client.post("/admin/login", base_url=ORIGIN, headers={"Origin": ORIGIN},
                                  data={"csrf": csrf, "password": PASSWORD})
        self.assertEqual(signin.status_code, 303)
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
        otp = re.search(r'<output id="code">([0-9]{8})</output>', data.get_data(as_text=True))[1]
        self.assertNotIn(otp.encode(), self.admin().data)
        self.assertEqual(self.login(otp).status_code, 200)
        self.assertIn("演示设备1", self.admin().get_data(as_text=True))
        self.assertEqual(self.admin("/admin/users", action="disable", uid=self.uid, csrf=csrf).status_code, 200)
        self.assertEqual(self.admin("/admin/users", action="search", phone=PHONE, csrf=csrf).status_code, 200)
        self.assertEqual(self.admin("/admin/users", action="authorize", phone="13800000000", csrf=csrf).status_code, 200)
        self.assertEqual(self.admin("/admin/users", action="delete", uid=self.uid, csrf=csrf).status_code, 400)
        self.assertEqual(self.admin("/admin/logout", csrf=csrf).status_code, 303)
        self.assertNotIn(PHONE.encode(), self.admin().data)
        self.client.set_cookie("__Host-nurse-admin", cookie.split(";",1)[0].split("=",1)[1],domain="example.test")
        self.assertNotIn(PHONE.encode(), self.admin().data)

    def test_limits(self):
        csrf = self.csrf()
        for _ in range(5):
            self.assertEqual(self.admin("/admin/login", csrf=csrf, password="wrong").status_code, 401)
        self.assertEqual(self.admin("/admin/login", csrf=csrf, password=PASSWORD).status_code, 429)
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
