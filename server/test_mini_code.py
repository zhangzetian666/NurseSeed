"""Exercise only the isolated test database and generated sample pixels."""
import hashlib
from io import BytesIO
import os

from PIL import Image, PngImagePlugin

from app import WEB_COOKIE, create_app
from mini_code import MAX_FILE, MAX_OUTPUT
from test_auth import AuthFixture, CONFIG, ORIGIN, PHONE, USERNAME

UPLOAD = "/admin/mini-code/upload"
REMOVE = "/admin/mini-code/remove"
VIEW = "/admin?view=mini-code"
NATIVE = "/api/mini-code"
WEB = "/api/web/mini-code"


def picture(fmt="PNG", color="navy", size=(96, 96)):
    dest = BytesIO()
    image = Image.new("RGB", size, color)
    info = PngImagePlugin.PngInfo()
    info.add_text("Author", "private name")
    image.save(dest, fmt, pnginfo=info)
    return dest.getvalue()


class CodeTests(AuthFixture):
    def setUp(self):
        super().setUp()
        self.signin()
        self.key = self.csrf()

    def publish(self, raw=None, previous="", expected=303, **overrides):
        fields = dict(csrf=self.key, previous=previous, confirm="publish",
                      image=(BytesIO(picture() if raw is None else raw), "example.png"))
        result = self.admin(UPLOAD, **(fields | overrides))
        # The test client's multipart encoder can spool its request to disk.
        result.request.input_stream.close()
        self.assertEqual(result.status_code, expected)
        if expected == 303:
            self.assertIn(result.location, (VIEW, "/admin/?view=mini-code"))
            return self.store.overview(view="mini-code")["mini_code"]["sha256"]

    def remove(self, previous, expected=303, **overrides):
        fields = dict(csrf=self.key, previous=previous, confirm="remove")
        self.assertEqual(self.admin(REMOVE, **(fields | overrides)).status_code, expected)

    def native(self, token, digest, device=1):
        return self.client.post(NATIVE, base_url=ORIGIN, headers={"Authorization": "Bearer " + token},
                                json={"deviceId": f"{device:032x}", "sha256": digest})

    def browser(self, digest, device=2, origin=ORIGIN):
        return self.client.post(WEB, base_url=ORIGIN, json={"sha256": digest},
                                headers={"X-Nurse-Device": f"{device:032x}", "Origin": origin})

    def test_full_lifecycle(self):
        self.assertIn("尚未发布", self.admin(VIEW).text)
        original = picture() + b"untrusted trailing data"
        digest = self.publish(original)
        self.assertRegex(digest, "^[a-f0-9]{64}$")
        self.assertIn(digest, self.admin(VIEW).text)
        self.assertNotIn(PHONE, self.admin(VIEW).text)
        image = self.admin("/admin/mini-code/" + digest)
        self.assertEqual(image.mimetype, "image/png")
        self.assertEqual(hashlib.sha256(image.data).hexdigest(), digest)
        self.assertNotIn(b"untrusted", image.data)
        self.assertNotIn(b"private name", image.data)
        self.assertNotIn(image.data, self.db.read_bytes())
        self.assertEqual(image.headers["Cache-Control"], "no-store")
        owner_session = self.login()
        native = owner_session.json["token"]
        self.assertEqual(owner_session.json["miniCodeSha"], digest)
        self.assertEqual(self.web("login", 2).json["miniCodeSha"], digest)
        for response in (self.native(native, digest), self.browser(digest)):
            self.assertEqual(response.mimetype, image.mimetype)
            self.assertEqual(response.data, image.data)
            self.assertEqual(response.headers["X-Content-Type-Options"], "nosniff")
        updated = self.publish(picture("JPEG", "red"), previous=digest)
        self.assertNotEqual(updated, digest)
        self.assertEqual(self.native(native, digest).status_code, 404)
        self.assertEqual(self.browser(digest).status_code, 404)
        self.assertEqual(self.status(native).json["miniCodeSha"], updated)
        self.assertEqual(self.web("session", 2).json["miniCodeSha"], updated)
        self.remove(updated)
        self.assertEqual(self.status(native).json["miniCodeSha"], "")
        self.assertEqual(self.web("session", 2).json["miniCodeSha"], "")
        self.assertEqual(self.native(native, updated).status_code, 404)
        self.assertEqual(self.browser(updated).status_code, 404)
        self.assertEqual(self.admin("/admin/mini-code/" + updated).status_code, 404)
        self.assertEqual(len(self.store.overview()["accounts"][0]["devices"]), 2)
        logs = [r for r in self.store.overview(view="logs")["logs"] if "小程序码" in r["action"]]
        self.assertEqual([r["action"] for r in logs], ["移除小程序码", "发布小程序码", "发布小程序码"])
        self.assertTrue(all(r["success"] and r["actor"] == USERNAME for r in logs))

    def test_manager_can_only_read(self):
        digest = self.publish()
        name = "member"
        _, password = self.add_manager(name)
        client = self.app.test_client()
        path = "/admin/mini-code/" + digest
        self.assertEqual(client.get(path, base_url=ORIGIN).status_code, 401)
        self.signin(client, name, password)
        self.assertNotIn(UPLOAD, client.get(VIEW, base_url=ORIGIN).text)
        self.assertEqual(client.get(path, base_url=ORIGIN).status_code, 200)
        csrf = self.csrf(client)
        for path, confirm in ((UPLOAD, "publish"), (REMOVE, "remove")):
            result = client.post(path, base_url=ORIGIN, data=dict(
                csrf=csrf, previous=digest, confirm=confirm, image=(BytesIO(picture()), "test.jpg")))
            self.assertEqual(result.status_code, 403)
        logs = self.store.overview(view="logs")["logs"]
        self.assertTrue(all(not r["success"] and r["actor"] == name for r in logs[:2]))
        self.assertIn(digest, self.admin(VIEW).text)

    def test_confirmation_csrf_and_reviewed_version(self):
        digest = self.publish()
        for field, value, expected in (("previous", "", 409), ("confirm", "", 400), ("csrf", "-", 403)):
            fields = {"previous": digest, field: value}
            self.publish(expected=expected, **fields)
            self.remove(expected=expected, **fields)
        post = self.client.post(REMOVE, base_url=ORIGIN, headers={"Origin": "https://other.test"},
                                data={"previous": digest, "confirm": "remove", "csrf": self.key})
        self.assertEqual(post.status_code, 403)
        self.assertIn(digest, self.admin(VIEW).text)
        after_restart = create_app(dict(CONFIG), self.db).extensions["auth_store"]
        self.assertEqual(after_restart.code_image(digest)[1], self.admin("/admin/mini-code/" + digest).data)

    def test_image_and_request_bounds(self):
        digest = self.publish()
        for raw in (b"", b"<svg/>", b"%PDF", picture("GIF"), picture(size=(2049, 10)), picture()[:42]):
            self.publish(raw, digest, 400)
        frames = BytesIO()
        Image.new("RGB", (96, 96)).save(frames, "PNG", save_all=True,
                                        append_images=[Image.new("RGB", (96, 96), "white")])
        self.publish(frames.getvalue(), digest, 400)
        self.publish(b"X" * (MAX_FILE + 1), digest, 413)
        self.publish(b"X" * (MAX_FILE + 20000), digest, 413)
        self.assertIn(digest, self.admin(VIEW).text)
        self.assertEqual(self.admin(REMOVE, csrf=self.key, extra="X" * 20000).status_code, 413)
        self.assertEqual(self.client.post(NATIVE, base_url=ORIGIN, json={"x": "X" * 20000}).status_code, 413)
        # Larger than the ordinary request cap. The normalized PNG would exceed
        # the output limit so this image must use the JPEG fallback.
        file = BytesIO()
        Image.frombytes("RGB", (660, 660), os.urandom(660 * 660 * 3)).save(file, "PNG")
        latest = self.publish(file.getvalue(), digest)
        preview = self.admin("/admin/mini-code/" + latest)
        self.assertEqual(preview.mimetype, "image/jpeg")
        self.assertLessEqual(len(preview.data), MAX_OUTPUT)
        self.assertEqual(hashlib.sha256(preview.data).hexdigest(), latest)

    def test_protected_code_endpoints(self):
        digest = self.publish()
        self.assertEqual(self.browser(digest).status_code, 401)
        self.assertEqual(self.native("bad", digest).status_code, 401)
        self.assertEqual(self.admin(NATIVE).status_code, 405)
        token = self.login(platform="android").json["token"]
        self.assertEqual(self.native(token, digest).status_code, 200)
        self.assertEqual(self.native(token, digest, 2).status_code, 401)
        self.web("login", 2)
        cookie = self.client.get_cookie(WEB_COOKIE, domain="example.test")
        self.assertEqual(self.native(cookie.value, digest, 2).status_code, 401)
        self.assertEqual(self.browser(digest, origin="null").status_code, 403)
        self.assertEqual(self.browser(digest, device=1).status_code, 401)
        for invalid in ("not a digest", None, 42, [], {}):
            self.assertEqual(self.native(token, invalid).status_code, 400)
            self.assertEqual(self.browser(invalid).status_code, 400)
        self.store.manage(self.uid, "disable")
        self.assertEqual(self.browser(digest).status_code, 401)
        self.assertEqual(self.native(token, digest).status_code, 401)
