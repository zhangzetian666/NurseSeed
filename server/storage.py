"""SQLite authorization store. All mutable authorization checks are made under a write lock."""
import base64
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
import hashlib
import hmac
import re
import secrets
import sqlite3
import time

from cryptography.fernet import Fernet


TOKEN_TTL = 30 * 86400
ADMIN_TTL = 1800
ZONE = timezone(timedelta(hours=8))
PAGE_SIZE = 20
AUDIT_LIMIT = 10000
WEEK = 7 * 86400
PLATFORM_LABELS = {"windows": "Windows", "android": "Android", "web": "网页端"}
BAD_LOGIN = "手机号未授权、已停用或已到期，请联系管理员。"
BAD_SESSION = "登录已过期、已被撤销或设备不匹配，请重新登录。"
RATE_LIMITED = "尝试次数过多，请稍后再试或联系管理员。"
EVENTS = {
    "admin_login": "管理员登录", "admin_logout": "管理员退出", "credentials": "修改管理员账号或密码",
    "login": "设备登录", "client_logout": "设备退出", "authorize": "添加授权", "batch": "批量授权",
    "update": "修改授权", "extend": "延长授权",
    "enable": "启用授权", "disable": "停用并下线", "logout_all": "全部设备下线",
    "logout": "强制下线", "unbind": "解绑并下线", "delete": "删除授权",
    "admin_add": "新增管理员", "admin_delete": "删除管理员",
    "mini_publish": "发布小程序码", "mini_remove": "移除小程序码",
}


class Refused(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def phone_number(raw):
    if not isinstance(raw, str) or not re.fullmatch(r"1[3-9][0-9]{9}", raw):
        raise Refused("请输入 11 位大陆手机号。")
    return raw


def device_id(raw):
    if not isinstance(raw, str) or not re.fullmatch("[0-9a-f]{32}", raw):
        raise Refused("设备标识无效。")
    return raw


def expiry_date(epoch):
    # A date selected in the admin UI is valid through the end of that day in China.
    return datetime.fromtimestamp(epoch - 1, ZONE).date().isoformat() if epoch else ""


def deadline(value):
    if value == "":
        return 0
    try:
        if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
            raise ValueError
        day = date.fromisoformat(value)
        if not 1970 <= day.year < 9999:
            raise ValueError
        return int(datetime(day.year, day.month, day.day, tzinfo=ZONE).timestamp()) + 86400
    except (ValueError, OverflowError, OSError):
        raise Refused("请填写有效到期日，或留空设为长期。") from None


def clean_note(text):
    if not isinstance(text, str) or len(text) > 80 or not text.isprintable():
        raise Refused("备注或搜索内容请使用 80 字以内的单行文字。")
    return text.strip()


DEVICE_SCHEMA = """
CREATE TABLE IF NOT EXISTS devices(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  slot INTEGER NOT NULL CHECK(slot IN (1,2)),
  fingerprint BLOB NOT NULL,
  platform TEXT NOT NULL CHECK(platform IN ('windows','android','web')),
  name_enc BLOB NOT NULL,
  bound INTEGER NOT NULL, seen INTEGER NOT NULL,
  token BLOB UNIQUE, expires INTEGER NOT NULL,
  UNIQUE(account,slot), UNIQUE(account,fingerprint)
);
"""

SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone_tag BLOB UNIQUE NOT NULL,
  phone_enc BLOB NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  created INTEGER NOT NULL,
  note_enc BLOB, expires_at INTEGER NOT NULL DEFAULT 0
);
""" + DEVICE_SCHEMA + """
CREATE TABLE IF NOT EXISTS operators(
  id INTEGER PRIMARY KEY AUTOINCREMENT, seed BLOB, revision BLOB NOT NULL UNIQUE,
  username_tag BLOB NOT NULL UNIQUE, username_enc BLOB NOT NULL, password_enc BLOB NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS admins(
  token BLOB PRIMARY KEY, expires INTEGER NOT NULL, admin_id INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS quotas(tag BLOB PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS quota_expiry ON quotas(until);
CREATE TABLE IF NOT EXISTS audit(
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, masked_enc BLOB,
  action TEXT NOT NULL, platform TEXT NOT NULL, success INTEGER NOT NULL, actor_enc BLOB
);
CREATE TABLE IF NOT EXISTS mini_code(
  id INTEGER PRIMARY KEY CHECK(id=1), sha256 TEXT NOT NULL,
  updated INTEGER NOT NULL, mime TEXT NOT NULL CHECK(mime IN ('image/png','image/jpeg')),
  image_enc BLOB NOT NULL
);
"""


class Store:
    def __init__(self, path, key):
        self.path = path
        self.cipher = Fernet(key)
        self.mac_key = hmac.digest(base64.urlsafe_b64decode(key), b"nurseseed/auth-v1", "sha256")
        with self.connection() as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.executescript(SCHEMA)
        # Existing databases retain all bindings. Old authorizations have no deadline.
        with self.connection(True) as db:
            self._migrate_devices(db)
            columns = {r["name"] for r in db.execute("PRAGMA table_info(accounts)")}
            if "note_enc" not in columns:
                db.execute("ALTER TABLE accounts ADD COLUMN note_enc BLOB")
            if "expires_at" not in columns:
                db.execute("ALTER TABLE accounts ADD COLUMN expires_at INTEGER NOT NULL DEFAULT 0")
            # Drop obsolete challenges in place, preserving primary keys and referencing devices.
            for obsolete in ("otp", "otp_until", "failures", "locked_until"):
                if obsolete in columns:
                    db.execute("ALTER TABLE accounts DROP COLUMN " + obsolete)
            if "admin_id" not in {r["name"] for r in db.execute("PRAGMA table_info(admins)")}:
                db.execute("ALTER TABLE admins ADD COLUMN admin_id INTEGER NOT NULL DEFAULT 1")
            if "actor_enc" not in {r["name"] for r in db.execute("PRAGMA table_info(audit)")}:
                db.execute("ALTER TABLE audit ADD COLUMN actor_enc BLOB")
            # Earlier versions enforced CHECK(id=1). Keep that account's current
            # encrypted credentials, bootstrap marker and sessions as the owner.
            if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='administrator'").fetchone():
                owner = db.execute("SELECT * FROM administrator WHERE id=1").fetchone()
                if owner:
                    tag = self.tag("username", self.decrypt(owner["username_enc"]).lower())
                    db.execute("INSERT INTO operators VALUES(1,?,?,?,?,?,0)",
                               (owner["seed"], owner["revision"], tag, owner["username_enc"], owner["password_enc"]))
                db.execute("DROP TABLE administrator")

    @staticmethod
    def _migrate_devices(db):
        # SQLite cannot alter a CHECK constraint in place. Rebuild atomically and
        # preserve the high-water mark so stale forms never refer to a recycled id.
        schema = db.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='devices'").fetchone()[0]
        if "'web'" in schema.lower():
            return
        seq = db.execute("SELECT seq FROM sqlite_sequence WHERE name='devices'").fetchone()
        db.execute("ALTER TABLE devices RENAME TO devices_before_web")
        db.execute(DEVICE_SCHEMA)
        db.execute("""INSERT INTO devices(id,account,slot,fingerprint,platform,name_enc,bound,seen,token,expires)
                      SELECT id,account,slot,fingerprint,platform,name_enc,bound,seen,token,expires
                      FROM devices_before_web""")
        db.execute("DROP TABLE devices_before_web")
        if seq:
            db.execute("UPDATE sqlite_sequence SET seq=MAX(seq,?) WHERE name='devices'", (seq[0],))

    def tag(self, purpose, value):
        return hmac.digest(self.mac_key, (purpose + "\0" + value).encode(), "sha256")

    def encrypt(self, text):
        return self.cipher.encrypt(text.encode())

    def decrypt(self, data):
        return self.cipher.decrypt(data).decode()

    @contextmanager
    def connection(self, write=False):
        db = sqlite3.connect(self.path, timeout=8, isolation_level=None)
        try:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys=ON")
            if write:
                db.execute("BEGIN IMMEDIATE")
            yield db
            db.commit()
        finally:
            # Closing rolls back an uncommitted transaction, including on Refused.
            db.close()

    def rate(self, scope, key, limit, seconds):
        """Persist limits across workers, restarts and cookie changes."""
        tag = self.tag("quota:" + scope, key)
        with self.connection(True) as db:
            now = int(time.time())
            db.execute("DELETE FROM quotas WHERE until<=?", (now,))
            db.execute("DELETE FROM admins WHERE expires<=?", (now,))
            row = db.execute("SELECT count FROM quotas WHERE tag=?", (tag,)).fetchone()
            if row and row["count"] >= limit:
                raise Refused(RATE_LIMITED, 429)
            db.execute("""INSERT INTO quotas VALUES(?,1,?)
                       ON CONFLICT(tag) DO UPDATE SET count=count+1""", (tag, now + seconds))

    def refund_attempt(self, scope, key):
        """Keep the password failure budget independent of successful admin work."""
        with self.connection(True) as db:
            db.execute("UPDATE quotas SET count=MAX(0,count-1) WHERE tag=?",
                       (self.tag("quota:" + scope, key),))

    def init_admin(self, username, password_hash):
        # A new CLI password hash explicitly resets the account. Re-reading unchanged
        # bootstrap settings on restart must never undo a change made in the web UI.
        seed = self.tag("admin-seed", username + "\0" + password_hash)
        with self.connection(True) as db:
            row = db.execute("SELECT seed FROM operators WHERE id=1").fetchone()
            if not row or not hmac.compare_digest(row["seed"], seed):
                tag = self._unique_name(db, username, 1)
                db.execute("""INSERT INTO operators VALUES(1,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
                              seed=excluded.seed,revision=excluded.revision,username_tag=excluded.username_tag,
                              username_enc=excluded.username_enc,password_enc=excluded.password_enc""",
                           (seed, secrets.token_bytes(32), tag, self.encrypt(username),
                            self.encrypt(password_hash), int(time.time())))
                db.execute("DELETE FROM admins")

    def _unique_name(self, db, username, except_id=0):
        tag = self.tag("username", username.lower())
        if db.execute("SELECT 1 FROM operators WHERE username_tag=? AND id<>?", (tag, except_id)).fetchone():
            raise Refused("管理员账号已存在，请换用其他账号。", 409)
        return tag

    def _active_admin(self, db, sid, *, owner_only=False):
        user = db.execute("""SELECT o.* FROM admins s JOIN operators o ON o.id=s.admin_id
                             WHERE s.token=? AND s.expires>?""",
                          (self.tag("admin", sid), int(time.time()))).fetchone()
        if not user:
            raise Refused("管理会话已到期，请重新登录。", 401)
        if owner_only and user["id"] != 1:
            raise Refused("仅主管理员可以执行此操作。", 403)
        return user

    @staticmethod
    def _mini_sha(db):
        row = db.execute("SELECT sha256 FROM mini_code WHERE id=1").fetchone()
        return row[0] if row else ""

    def check_code_owner(self, sid):
        # Reject non-owners before spending resources on image decoding.
        with self.connection() as db:
            self._active_admin(db, sid, owner_only=True)

    def change_code(self, sid, previous, image):
        with self.connection(True) as db:
            actor = self._active_admin(db, sid, owner_only=True)
            if previous != self._mini_sha(db):
                raise Refused("小程序码已经更新，请刷新页面核对后再操作。", 409)
            if image is None:
                if not db.execute("DELETE FROM mini_code WHERE id=1").rowcount:
                    raise Refused("当前没有可移除的小程序码。", 404)
                self.record(db, "mini_remove", actor=actor)
            else:
                mime, data = image
                db.execute("INSERT OR REPLACE INTO mini_code VALUES(1,?,?,?,?)",
                           (hashlib.sha256(data).hexdigest(), int(time.time()), mime, self.cipher.encrypt(data)))
                self.record(db, "mini_publish", actor=actor)

    def code_image(self, digest):
        if not isinstance(digest, str) or not re.fullmatch("[0-9a-f]{64}", digest):
            raise Refused("请指定有效的小程序码版本。")
        with self.connection() as db:
            row = db.execute("SELECT mime,image_enc FROM mini_code WHERE id=1 AND sha256=?", (digest,)).fetchone()
        if not row:
            raise Refused("小程序码未发布或该版本已失效。", 404)
        return row["mime"], self.cipher.decrypt(row["image_enc"])

    def credentials(self, username=None, *, sid=None, owner_only=False):
        with self.connection() as db:
            if sid is not None:
                row = self._active_admin(db, sid, owner_only=owner_only)
            else:
                row = None
                if username is not None:
                    row = db.execute("SELECT * FROM operators WHERE username_tag=?",
                                     (self.tag("username", username.lower()),)).fetchone()
                # Unknown names still incur the password KDF cost; login also
                # compares the supplied name against the one returned here.
                if not row:
                    row = db.execute("SELECT * FROM operators WHERE id=1").fetchone()
            return self.decrypt(row["username_enc"]), self.decrypt(row["password_enc"]), row["revision"]

    def update_admin(self, sid, revision, username, password_hash):
        with self.connection(True) as db:
            actor = self._active_admin(db, sid)
            if not hmac.compare_digest(actor["revision"], revision):
                raise Refused("管理员信息已更改，请重新登录。", 401)
            tag = self._unique_name(db, username, actor["id"])
            db.execute("UPDATE operators SET username_tag=?,username_enc=?,password_enc=?,revision=? WHERE id=?",
                       (tag, self.encrypt(username), self.encrypt(password_hash), secrets.token_bytes(32), actor["id"]))
            db.execute("DELETE FROM admins WHERE admin_id=?", (actor["id"],))
            self.record(db, "credentials", actor=actor)

    def add_manager(self, sid, revision, username, password_hash):
        with self.connection(True) as db:
            actor = self._active_admin(db, sid, owner_only=True)
            if not hmac.compare_digest(actor["revision"], revision):
                raise Refused("管理员信息已更改，请重新登录。", 401)
            tag = self._unique_name(db, username)
            db.execute("""INSERT INTO operators(revision,username_tag,username_enc,password_enc,created)
                          VALUES(?,?,?,?,?)""", (secrets.token_bytes(32), tag, self.encrypt(username),
                                                 self.encrypt(password_hash), int(time.time())))
            self.record(db, "admin_add", actor=actor)

    def delete_manager(self, sid, revision, admin_id):
        with self.connection(True) as db:
            actor = self._active_admin(db, sid, owner_only=True)
            if not hmac.compare_digest(actor["revision"], revision):
                raise Refused("管理员信息已更改，请重新登录。", 401)
            if not admin_id or not 1 < admin_id < 2**63:
                raise Refused("请指定要删除的普通管理员。")
            if not db.execute("DELETE FROM operators WHERE id=?", (admin_id,)).rowcount:
                raise Refused("找不到指定的管理员。", 404)
            db.execute("DELETE FROM admins WHERE admin_id=?", (admin_id,))
            self.record(db, "admin_delete", actor=actor)

    def record(self, db, action, phone="", platform="", success=True, actor=None):
        # Actor is a verified database identity, never the submitted login name.
        masked = None
        if isinstance(phone, str) and re.fullmatch(r"1[3-9][0-9]{9}", phone):
            masked = self.encrypt(phone[:3] + "****" + phone[-4:])
        if not isinstance(platform, str) or platform not in PLATFORM_LABELS:
            platform = ""
        event = db.execute("INSERT INTO audit(ts,masked_enc,action,platform,success,actor_enc) VALUES(?,?,?,?,?,?)",
                           (int(time.time()), masked, EVENTS[action], platform, int(success),
                            actor["username_enc"] if actor else None))
        db.execute("DELETE FROM audit WHERE id<=?", (event.lastrowid - AUDIT_LIMIT,))

    def audit(self, action, phone="", platform="", success=True, *, sid=None):
        with self.connection(True) as db:
            self.record(db, action, phone, platform, success, self._active_admin(db, sid) if sid else None)

    def start_admin(self, revision=None):
        sid = secrets.token_urlsafe(32)
        with self.connection(True) as db:
            if revision is None:
                actor = db.execute("SELECT * FROM operators WHERE id=1").fetchone()
            else:
                actor = db.execute("SELECT * FROM operators WHERE revision=?", (revision,)).fetchone()
            if not actor:
                raise Refused("管理员信息已更改，请重新登录。", 401)
            db.execute("INSERT INTO admins(token,expires,admin_id) VALUES(?,?,?)",
                       (self.tag("admin", sid), int(time.time()) + ADMIN_TTL, actor["id"]))
            self.record(db, "admin_login", actor=actor)
        return sid

    def is_admin(self, sid):
        if not sid:
            return False
        with self.connection() as db:
            return db.execute("SELECT 1 FROM admins WHERE token=? AND expires>?",
                              (self.tag("admin", sid), int(time.time()))).fetchone() is not None

    def stop_admin(self, sid):
        with self.connection(True) as db:
            actor = db.execute("""SELECT o.* FROM admins s JOIN operators o ON o.id=s.admin_id
                                  WHERE s.token=?""", (self.tag("admin", sid),)).fetchone()
            if actor:
                db.execute("DELETE FROM admins WHERE token=?", (self.tag("admin", sid),))
                self.record(db, "admin_logout", actor=actor)

    def login(self, data):
        try:
            return self._login(data)
        except Refused:
            self.audit("login", data.get("phone"), data.get("platform"), False)
            raise

    def _login(self, data):
        phone = phone_number(data.get("phone"))
        identity = device_id(data.get("deviceId"))
        name, platform = data.get("deviceName"), data.get("platform")
        if not isinstance(platform, str) or platform not in PLATFORM_LABELS:
            raise Refused("不支持的登录平台。")
        if not isinstance(name, str) or not name.isprintable() or not 1 <= len(name.strip()) <= 64:
            raise Refused("设备名称需要 1 至 64 个可显示的字符。")
        self.rate("login-phone", phone, 12, 300)
        with self.connection(True) as db:
            now = int(time.time())
            user = db.execute("""SELECT id,expires_at FROM accounts WHERE phone_tag=? AND enabled=1
                                 AND (expires_at=0 OR expires_at>?)""",
                              (self.tag("phone", phone), now)).fetchone()
            if not user:
                raise Refused(BAD_LOGIN, 401)
            uid = user["id"]
            fp = self.tag(f"device:{uid}", identity)
            row = db.execute("SELECT id,platform FROM devices WHERE account=? AND fingerprint=?",
                             (uid, fp)).fetchone()
            if row and row["platform"] != platform:
                raise Refused("设备标识与已绑定系统不一致。", 409)
            if not row:
                taken = {r[0] for r in db.execute("SELECT slot FROM devices WHERE account=?", (uid,))}
                slot = next((s for s in (1, 2) if s not in taken), None)
                if slot is None:
                    raise Refused("已绑定 2 台设备，请联系管理员解绑后重试。", 409)
            token = secrets.token_urlsafe(32)
            expires = min(now + TOKEN_TTL, user["expires_at"] or now + TOKEN_TTL)
            digest = self.tag("token", token)
            encrypted_name = self.encrypt(name.strip())
            if row:
                db.execute("UPDATE devices SET name_enc=?,seen=?,token=?,expires=? WHERE id=?",
                           (encrypted_name, now, digest, expires, row["id"]))
            else:
                db.execute("""INSERT INTO devices
                           (account,slot,fingerprint,platform,name_enc,bound,seen,token,expires)
                           VALUES(?,?,?,?,?,?,?,?,?)""", (uid, slot, fp, platform, encrypted_name,
                                                         now, now, digest, expires))
            self.record(db, "login", phone, platform)
            return {"token": token, "phone": phone, "expiresAt": expires, "miniCodeSha": self._mini_sha(db)}

    def session(self, data, authorization, logout=False, *, web=False):
        auth = re.fullmatch(r"Bearer ([A-Za-z0-9_-]{43})", authorization, re.IGNORECASE | re.ASCII)
        if not auth:
            raise Refused(BAD_SESSION, 401)
        identity = device_id(data.get("deviceId"))
        with self.connection(True) as db:
            now = int(time.time())
            found = db.execute("""SELECT d.*, a.phone_enc, a.expires_at FROM devices d JOIN accounts a ON a.id=d.account
                               WHERE token=? AND expires>? AND enabled=1 AND (a.expires_at=0 OR a.expires_at>?)""",
                               (self.tag("token", auth[1]), now, now)).fetchone()
            if (not found or (found["platform"] == "web") != web
                    or not hmac.compare_digest(found["fingerprint"], self.tag(f"device:{found['account']}", identity))):
                raise Refused(BAD_SESSION, 401)
            if logout:
                db.execute("UPDATE devices SET token=NULL,expires=0 WHERE id=?", (found["id"],))
                self.record(db, "client_logout", self.decrypt(found["phone_enc"]), found["platform"])
                return {"ok": True}
            if found["seen"] + 60 <= now:
                db.execute("UPDATE devices SET seen=? WHERE id=?", (now, found["id"]))
            return {"phone": self.decrypt(found["phone_enc"]), "miniCodeSha": self._mini_sha(db),
                    "expiresAt": min(found["expires"], found["expires_at"] or found["expires"])}

    def authorize(self, raw, note="", expires="", *, sid=None):
        phone = phone_number(raw)
        added = self._add([phone], note, expires, "authorize", sid)
        if not added:
            raise Refused("该手机号已存在，请查找后查看授权状态。", 409)

    def batch(self, phones, note="", expires="", *, sid=None):
        if not isinstance(phones, str):
            raise Refused("请每行输入一个手机号。")
        lines = [line.strip() for line in phones.splitlines() if line.strip()]
        if not 1 <= len(lines) <= 100:
            raise Refused("每批请输入 1 至 100 个手机号，每行一个。")
        for i, phone in enumerate(lines, 1):
            if not re.fullmatch(r"1[3-9][0-9]{9}", phone):
                raise Refused(f"第 {i} 个手机号格式不正确，本批未添加。")
        return self._add(dict.fromkeys(lines), note, expires, "batch", sid)

    def _add(self, phones, note, expires, action, sid):
        note, until = clean_note(note), deadline(expires)
        added = 0
        with self.connection(True) as db:
            actor = self._active_admin(db, sid) if sid else None
            for phone in phones:
                cur = db.execute("""INSERT INTO accounts(phone_tag,phone_enc,created,note_enc,expires_at)
                                  VALUES(?,?,?,?,?) ON CONFLICT(phone_tag) DO NOTHING""",
                                 (self.tag("phone", phone), self.encrypt(phone), int(time.time()),
                                  self.encrypt(note) if note else None, until))
                added += cur.rowcount
                self.record(db, action, phone, success=bool(cur.rowcount), actor=actor)
        return added

    def manage(self, uid, action, device=None, confirm="", note=None, expires=None, days=None, *, sid=None):
        phone, platform = "", ""
        try:
            with self.connection(True) as db:
                actor = self._active_admin(db, sid) if sid else None
                user = db.execute("SELECT * FROM accounts WHERE id=?", (uid,)).fetchone()
                if not user:
                    raise Refused("找不到该授权记录，请刷新。", 404)
                phone = self.decrypt(user["phone_enc"])
                if action in ("unbind", "logout"):
                    found = db.execute("SELECT platform FROM devices WHERE id=? AND account=?",
                                       (device, uid)).fetchone()
                    if not found:
                        raise Refused("找不到该设备，请刷新。", 404)
                    platform = found["platform"]
                self._manage(db, user, action, device, confirm, note, expires, days)
                self.record(db, action, phone, platform, actor=actor)
        except Refused:
            if action in EVENTS:
                self.audit(action, phone, platform, False, sid=sid)
            raise

    def _manage(self, db, user, action, device, confirm, note, expires, days):
        now, uid = int(time.time()), user["id"]
        if action in ("update", "extend"):
            until = user["expires_at"]
            encrypted = user["note_enc"]
            if action == "update":
                if note is not None:
                    text = clean_note(note)
                    encrypted = self.encrypt(text) if text else None
                if expires is not None:
                    until = deadline(expires)
            else:
                if not until:
                    raise Refused("当前为长期授权，无需延期。", 409)
                if not re.fullmatch(r"[0-9]{1,4}", str(days)) or not 1 <= int(days) <= 3650:
                    raise Refused("请填写 1 至 3650 天的延期天数。")
                today = deadline(datetime.fromtimestamp(now, ZONE).date().isoformat())
                until = max(until, today) + int(days) * 86400
                if until > deadline("9998-12-31"):
                    raise Refused("延期超出可设置的日期范围。")
            db.execute("UPDATE accounts SET note_enc=?,expires_at=? WHERE id=?", (encrypted, until, uid))
            # Never resurrect an old session by extending the account later.
            if until and until <= now:
                db.execute("UPDATE devices SET token=NULL,expires=0 WHERE account=?", (uid,))
            elif until:
                db.execute("UPDATE devices SET expires=MIN(expires,?) WHERE account=?", (until, uid))
        elif action in ("disable", "enable", "logout_all"):
            if action in ("disable", "enable"):
                db.execute("UPDATE accounts SET enabled=? WHERE id=?", (action == "enable", uid))
            if action in ("disable", "logout_all"):
                db.execute("UPDATE devices SET token=NULL,expires=0 WHERE account=?", (uid,))
        elif action == "unbind":
            db.execute("DELETE FROM devices WHERE id=? AND account=?", (device, uid))
        elif action == "logout":
            db.execute("UPDATE devices SET token=NULL,expires=0 WHERE id=? AND account=?", (device, uid))
        elif action == "delete":
            if confirm != self.decrypt(user["phone_enc"])[-4:]:
                raise Refused("删除前请核对手机号后四位。")
            db.execute("DELETE FROM accounts WHERE id=?", (uid,))
        else:
            raise Refused("未知操作。")
        return None

    @staticmethod
    def _totals(db, now):
        counts = db.execute("""SELECT COUNT(*) AS total,
            COUNT(CASE WHEN enabled=1 AND (expires_at=0 OR expires_at>:now) THEN 1 END) AS enabled,
            COUNT(CASE WHEN enabled=0 THEN 1 END) AS disabled,
            COUNT(CASE WHEN expires_at>0 AND expires_at<=:now THEN 1 END) AS expired,
            COUNT(CASE WHEN enabled=1 AND expires_at>:now AND expires_at<=:soon THEN 1 END) AS expiring,
            (SELECT COUNT(*) FROM devices WHERE slot=2 AND account IN
                (SELECT account FROM devices WHERE slot=1)) AS full
            FROM accounts""", {"now": now, "soon": now + WEEK}).fetchone()
        devices = db.execute("""SELECT COUNT(*) AS devices,
            COUNT(CASE WHEN expires>? THEN 1 END) AS sessions,
            COUNT(CASE WHEN platform='windows' THEN 1 END) AS windows,
            COUNT(CASE WHEN platform='web' THEN 1 END) AS web,
            COUNT(CASE WHEN platform='android' THEN 1 END) AS android FROM devices""", (now,)).fetchone()
        return dict(counts) | dict(devices)

    def _device(self, row, account, now):
        return dict(id=row["id"], uid=account["id"], phone=account["phone"], note=account["note"],
                    name=self.decrypt(row["name_enc"]), platform=row["platform"], bound=row["bound"],
                    seen=row["seen"], expires=row["expires"], online=row["expires"] > now,
                    enabled=account["enabled"], expired=account["expired"])

    def _account(self, row, now):
        until = row["expires_at"]
        return dict(id=row["id"], phone=self.decrypt(row["phone_enc"]), enabled=bool(row["enabled"]),
                    created=row["created"], note=self.decrypt(row["note_enc"]) if row["note_enc"] else "",
                    expires=expiry_date(until), expires_at=until, expired=0 < until <= now,
                    expiring=bool(row["enabled"]) and now < until <= now + WEEK,
                    devices=[])

    def overview(self, query="", page=1, uid=None, filter="all", view="accounts", *, sid=None):
        now = int(time.time())
        query = clean_note(query)
        filters = {
            "all": "1", "enabled": "a.enabled=1 AND (a.expires_at=0 OR a.expires_at>:now)",
            "disabled": "a.enabled=0", "expired": "a.expires_at>0 AND a.expires_at<=:now",
            "expiring": "a.enabled=1 AND a.expires_at>:now AND a.expires_at<=:soon",
            "full": "(SELECT COUNT(*) FROM devices WHERE account=a.id)=2",
        }
        if filter not in filters or view not in ("accounts", "devices", "logs", "settings", "mini-code"):
            raise Refused("筛选条件不正确。")
        accounts, devices, logs, admins = [], [], [], []
        page = max(1, min(page, 100000))
        offset = (page - 1) * PAGE_SIZE
        matched = 0
        with self.connection() as db:
            db.execute("BEGIN")
            totals = self._totals(db, now)
            admin = self._active_admin(db, sid) if sid else db.execute("SELECT * FROM operators WHERE id=1").fetchone()
            username = self.decrypt(admin["username_enc"]) if admin else ""
            is_owner = bool(admin and admin["id"] == 1)
            code = None
            if view == "mini-code":
                code = db.execute("SELECT sha256,updated FROM mini_code WHERE id=1").fetchone()
            if is_owner and view == "settings":
                admins = [dict(id=row["id"], username=self.decrypt(row["username_enc"]),
                               created=row["created"], is_owner=row["id"] == 1)
                          for row in db.execute("SELECT id,username_enc,created FROM operators ORDER BY id")]
            if view == "logs":
                matched = db.execute("SELECT count(*) FROM audit").fetchone()[0]
                for row in db.execute("SELECT * FROM audit ORDER BY id DESC LIMIT ? OFFSET ?", (PAGE_SIZE, offset)):
                    actor = "用户端" if row["action"] in (EVENTS["login"], EVENTS["client_logout"]) else "—"
                    if row["actor_enc"]:
                        actor = self.decrypt(row["actor_enc"])
                    logs.append(dict(time=row["ts"], action=row["action"], actor=actor, success=bool(row["success"]),
                                     result="成功" if row["success"] else "失败",
                                     phone=self.decrypt(row["masked_enc"]) if row["masked_enc"] else "—",
                                     device=PLATFORM_LABELS.get(row["platform"], "—")))
            elif view in ("accounts", "devices"):
                params = dict(now=now, soon=now + WEEK, uid=uid, offset=offset, limit=PAGE_SIZE)
                source = " FROM accounts a"
                ordering = " ORDER BY a.id DESC"
                if view == "devices":
                    source += " JOIN devices d ON d.account=a.id"
                    ordering = " ORDER BY d.seen DESC,d.id DESC"
                source += " WHERE " + filters[filter]
                if uid is not None:
                    source += " AND a.id=:uid"
                fields = "a.*, d.id AS did" if view == "devices" else "a.*"
                rows = "SELECT " + fields + source + ordering
                if not query:
                    matched = db.execute("SELECT COUNT(*)" + source, params).fetchone()[0]
                    rows += " LIMIT :limit OFFSET :offset"
                # Partial matching decrypts only the filtered rows, never creating a plaintext index.
                needle = query.casefold()
                for row in db.execute(rows, params):
                    user = self._account(row, now)
                    if query:
                        if needle not in user["phone"] and needle not in user["note"].casefold():
                            continue
                        matched += 1
                        if not offset < matched <= offset + PAGE_SIZE:
                            continue
                    if view == "devices":
                        device = db.execute("SELECT * FROM devices WHERE id=?", (row["did"],)).fetchone()
                        devices.append(self._device(device, user, now))
                    else:
                        for d in db.execute("SELECT * FROM devices WHERE account=? ORDER BY slot", (user["id"],)):
                            user["devices"].append(self._device(d, user, now))
                        accounts.append(user)
        pages = max(1, (matched + PAGE_SIZE - 1) // PAGE_SIZE)
        return dict(view=view, username=username, accounts=accounts, devices=devices, logs=logs,
                    is_owner=is_owner, admins=admins, mini_code=code,
                    totals=totals, query=query, filter=filter, now=now, page=page, pages=pages,
                    matched=matched, more=page < pages)
