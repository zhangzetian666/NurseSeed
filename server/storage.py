"""SQLite authorization store. All mutable authorization checks are made under a write lock."""
import base64
from contextlib import contextmanager
import hmac
import re
import secrets
import sqlite3
import time

from cryptography.fernet import Fernet


CODE_TTL = 300
TOKEN_TTL = 30 * 86400
ADMIN_TTL = 1800
LOCK_TTL = 900
BAD_LOGIN = "手机号未授权，或登录码错误、已失效。"
BAD_SESSION = "登录已过期、已被撤销或设备不匹配，请重新登录。"
LOCKED = "尝试次数过多，请稍后再试或联系管理员。"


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


SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone_tag BLOB UNIQUE NOT NULL,
  phone_enc BLOB NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  created INTEGER NOT NULL,
  otp BLOB, otp_until INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS devices(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  slot INTEGER NOT NULL CHECK(slot IN (1,2)),
  fingerprint BLOB NOT NULL,
  platform TEXT NOT NULL CHECK(platform IN ('windows','android')),
  name_enc BLOB NOT NULL,
  bound INTEGER NOT NULL, seen INTEGER NOT NULL,
  token BLOB UNIQUE, expires INTEGER NOT NULL,
  UNIQUE(account,slot), UNIQUE(account,fingerprint)
);
CREATE TABLE IF NOT EXISTS admins(token BLOB PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS quotas(tag BLOB PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS quota_expiry ON quotas(until);
"""


class Store:
    def __init__(self, path, key):
        self.path = path
        self.cipher = Fernet(key)
        self.mac_key = hmac.digest(base64.urlsafe_b64decode(key), b"nurseseed/auth-v1", "sha256")
        with self.connection() as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.executescript(SCHEMA)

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
                raise Refused(LOCKED, 429)
            db.execute("""INSERT INTO quotas VALUES(?,1,?)
                       ON CONFLICT(tag) DO UPDATE SET count=count+1""", (tag, now + seconds))

    def start_admin(self):
        sid = secrets.token_urlsafe(32)
        with self.connection(True) as db:
            db.execute("INSERT INTO admins VALUES(?,?)", (self.tag("admin", sid), int(time.time()) + ADMIN_TTL))
        return sid

    def is_admin(self, sid):
        if not sid:
            return False
        with self.connection() as db:
            return db.execute("SELECT 1 FROM admins WHERE token=? AND expires>?",
                              (self.tag("admin", sid), int(time.time()))).fetchone() is not None

    def stop_admin(self, sid):
        with self.connection(True) as db:
            db.execute("DELETE FROM admins WHERE token=?", (self.tag("admin", sid),))

    def login(self, data):
        phone = phone_number(data.get("phone"))
        code = data.get("code")
        identity = device_id(data.get("deviceId"))
        name, platform = data.get("deviceName"), data.get("platform")
        if not isinstance(code, str) or not re.fullmatch("[0-9]{8}", code):
            raise Refused("请输入 8 位数字登录码。")
        if platform not in ("windows", "android"):
            raise Refused("请使用 Windows 或 Android 客户端。")
        if not isinstance(name, str) or not name.isprintable() or not 1 <= len(name.strip()) <= 64:
            raise Refused("设备名称需要 1 至 64 个可显示的字符。")
        self.rate("login-phone", phone, 12, 300)
        error = Refused(BAD_LOGIN, 401)
        with self.connection(True) as db:
            now = int(time.time())
            user = db.execute("SELECT * FROM accounts WHERE phone_tag=? AND enabled=1",
                              (self.tag("phone", phone),)).fetchone()
            if user and user["locked_until"] > now:
                raise Refused(LOCKED, 429)
            if not user or not user["otp"] or user["otp_until"] <= now:
                raise error
            uid = user["id"]
            if not hmac.compare_digest(user["otp"], self.tag(f"code:{uid}", code)):
                if user["failures"] >= 4:
                    db.execute("UPDATE accounts SET otp=NULL,otp_until=0,locked_until=? WHERE id=?",
                               (now + LOCK_TTL, uid))
                    error = Refused(LOCKED, 429)
                else:
                    db.execute("UPDATE accounts SET failures=failures+1 WHERE id=?", (uid,))
            else:
                fp = self.tag(f"device:{uid}", identity)
                row = db.execute("SELECT * FROM devices WHERE account=? AND fingerprint=?", (uid, fp)).fetchone()
                if row and row["platform"] != platform:
                    raise Refused("设备标识与已绑定系统不一致。", 409)
                if not row:
                    taken = {r[0] for r in db.execute("SELECT slot FROM devices WHERE account=?", (uid,))}
                    slot = next((s for s in (1, 2) if s not in taken), None)
                    if slot is None:
                        raise Refused("已绑定 2 台设备。请联系管理员解绑一台后重试，当前登录码尚未使用。", 409)
                token = secrets.token_urlsafe(32)
                expires = now + TOKEN_TTL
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
                db.execute("UPDATE accounts SET otp=NULL,otp_until=0,failures=0 WHERE id=?", (uid,))
                return {"token": token, "phone": phone, "expiresAt": expires}
        # Raise after the commit so that a bad code never rolls back its own failure count.
        raise error

    def session(self, data, authorization, logout=False):
        auth = re.fullmatch(r"Bearer ([A-Za-z0-9_-]{43})", authorization, re.IGNORECASE | re.ASCII)
        if not auth:
            raise Refused(BAD_SESSION, 401)
        identity = device_id(data.get("deviceId"))
        with self.connection(True) as db:
            now = int(time.time())
            found = db.execute("""SELECT d.*, a.phone_enc FROM devices d JOIN accounts a ON a.id=d.account
                               WHERE token=? AND expires>? AND enabled=1""",
                               (self.tag("token", auth[1]), now)).fetchone()
            if not found or not hmac.compare_digest(found["fingerprint"],
                                                    self.tag(f"device:{found['account']}", identity)):
                raise Refused(BAD_SESSION, 401)
            if logout:
                db.execute("UPDATE devices SET token=NULL,expires=0 WHERE id=?", (found["id"],))
                return {"ok": True}
            if found["seen"] + 60 <= now:
                db.execute("UPDATE devices SET seen=? WHERE id=?", (now, found["id"]))
            return {"phone": self.decrypt(found["phone_enc"]), "expiresAt": found["expires"]}

    def authorize(self, raw):
        phone = phone_number(raw)
        with self.connection(True) as db:
            cur = db.execute("""INSERT INTO accounts(phone_tag,phone_enc,created)
                              VALUES(?,?,?) ON CONFLICT(phone_tag) DO NOTHING""",
                             (self.tag("phone", phone), self.encrypt(phone), int(time.time())))
            if not cur.rowcount:
                raise Refused("该手机号已存在，可查找后启用或生成登录码。", 409)

    def manage(self, uid, action, device=None, confirm=""):
        with self.connection(True) as db:
            user = db.execute("SELECT * FROM accounts WHERE id=?", (uid,)).fetchone()
            if not user:
                raise Refused("找不到该授权记录，请刷新。", 404)
            now = int(time.time())
            if action == "issue":
                if not user["enabled"]:
                    raise Refused("请先启用该手机号。", 409)
                if user["locked_until"] > now:
                    raise Refused("登录已锁定，解锁后才能生成新码。", 409)
                code = f"{secrets.randbelow(100_000_000):08d}"
                db.execute("UPDATE accounts SET otp=?,otp_until=?,failures=0 WHERE id=?",
                           (self.tag(f"code:{uid}", code), now + CODE_TTL, uid))
                return code
            if action in ("disable", "enable", "revoke", "unlock", "logout_all"):
                if action in ("disable", "enable"):
                    db.execute("UPDATE accounts SET enabled=? WHERE id=?", (action == "enable", uid))
                if action == "unlock":
                    db.execute("UPDATE accounts SET locked_until=0,failures=0 WHERE id=?", (uid,))
                if action in ("disable", "logout_all"):
                    db.execute("UPDATE devices SET token=NULL,expires=0 WHERE account=?", (uid,))
                db.execute("UPDATE accounts SET otp=NULL,otp_until=0 WHERE id=?", (uid,))
            elif action in ("unbind", "logout"):
                if action == "unbind":
                    # Keep a still-valid code usable after an over-limit device was refused.
                    cur = db.execute("DELETE FROM devices WHERE id=? AND account=?", (device, uid))
                else:
                    cur = db.execute("UPDATE devices SET token=NULL,expires=0 WHERE id=? AND account=?", (device, uid))
                if not cur.rowcount:
                    raise Refused("找不到该设备，请刷新。", 404)
            elif action == "delete":
                if confirm != self.decrypt(user["phone_enc"])[-4:]:
                    raise Refused("删除前请核对手机号后四位。")
                db.execute("DELETE FROM accounts WHERE id=?", (uid,))
            else:
                raise Refused("未知操作。")
        return None

    def overview(self, query="", page=1, uid=None):
        now, limit = int(time.time()), 20
        with self.connection() as db:
            totals = db.execute("""SELECT COUNT(*) total, COALESCE(SUM(enabled),0) enabled,
                                (SELECT COUNT(*) FROM devices WHERE expires>?) sessions FROM accounts""",
                                (now,)).fetchone()
            if uid is not None:
                rows = db.execute("SELECT * FROM accounts WHERE id=?", (uid,))
            elif query:
                rows = db.execute("SELECT * FROM accounts WHERE phone_tag=?", (self.tag("phone", phone_number(query)),))
            else:
                rows = db.execute("SELECT * FROM accounts ORDER BY id DESC LIMIT ? OFFSET ?",
                                  (limit, (page - 1) * limit))
            accounts = []
            for user in rows:
                devices = db.execute("SELECT * FROM devices WHERE account=? ORDER BY slot", (user["id"],))
                accounts.append({
                    "id": user["id"], "phone": self.decrypt(user["phone_enc"]), "enabled": user["enabled"],
                    "locked": user["locked_until"] > now, "code_until": user["otp_until"],
                    "devices": [{"id": d["id"], "name": self.decrypt(d["name_enc"]),
                                 "platform": d["platform"], "seen": d["seen"], "expires": d["expires"]}
                                for d in devices],
                })
        return dict(accounts=accounts, totals=totals, query=query, now=now, page=page,
                    more=not query and uid is None and page * limit < totals["total"])
