"""SQLite authorization store. All mutable authorization checks are made under a write lock."""
import base64
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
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
ZONE = timezone(timedelta(hours=8))
PAGE_SIZE = 20
AUDIT_LIMIT = 10000
WEEK = 7 * 86400
BAD_LOGIN = "手机号未授权，或登录码错误、已失效。"
BAD_SESSION = "登录已过期、已被撤销或设备不匹配，请重新登录。"
LOCKED = "尝试次数过多，请稍后再试或联系管理员。"
EVENTS = {
    "admin_login": "管理员登录", "admin_logout": "管理员退出", "credentials": "修改管理员账号或密码",
    "login": "设备登录", "client_logout": "设备退出", "authorize": "添加授权", "batch": "批量授权",
    "update": "修改授权", "extend": "延长授权", "issue": "生成登录码", "revoke": "作废登录码",
    "enable": "启用授权", "disable": "停用并下线", "logout_all": "全部设备下线",
    "logout": "强制下线", "unbind": "解绑并下线", "unlock": "解除锁定", "delete": "删除授权",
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
CREATE TABLE IF NOT EXISTS administrator(
  id INTEGER PRIMARY KEY CHECK(id=1), seed BLOB NOT NULL, revision BLOB NOT NULL,
  username_enc BLOB NOT NULL, password_enc BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS audit(
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, masked_enc BLOB,
  action TEXT NOT NULL, platform TEXT NOT NULL, success INTEGER NOT NULL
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
            columns = {r["name"] for r in db.execute("PRAGMA table_info(accounts)")}
            if "note_enc" not in columns:
                db.execute("ALTER TABLE accounts ADD COLUMN note_enc BLOB")
            if "expires_at" not in columns:
                db.execute("ALTER TABLE accounts ADD COLUMN expires_at INTEGER NOT NULL DEFAULT 0")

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

    def init_admin(self, username, password_hash):
        # A new CLI password hash explicitly resets the account. Re-reading unchanged
        # bootstrap settings on restart must never undo a change made in the web UI.
        seed = self.tag("admin-seed", username + "\0" + password_hash)
        with self.connection(True) as db:
            row = db.execute("SELECT seed FROM administrator WHERE id=1").fetchone()
            if not row or not hmac.compare_digest(row["seed"], seed):
                db.execute("INSERT OR REPLACE INTO administrator VALUES(1,?,?,?,?)",
                           (seed, secrets.token_bytes(32), self.encrypt(username), self.encrypt(password_hash)))
                db.execute("DELETE FROM admins")

    def credentials(self):
        with self.connection() as db:
            row = db.execute("SELECT * FROM administrator WHERE id=1").fetchone()
            return self.decrypt(row["username_enc"]), self.decrypt(row["password_enc"]), row["revision"]

    def update_admin(self, sid, revision, username, password_hash):
        with self.connection(True) as db:
            now = int(time.time())
            if not db.execute("SELECT 1 FROM admins WHERE token=? AND expires>?",
                              (self.tag("admin", sid), now)).fetchone():
                raise Refused("管理会话已到期，请重新登录。", 401)
            updated = db.execute("""UPDATE administrator SET username_enc=?, password_enc=?, revision=?
                                    WHERE id=1 AND revision=?""",
                                 (self.encrypt(username), self.encrypt(password_hash),
                                  secrets.token_bytes(32), revision))
            if not updated.rowcount:
                raise Refused("管理员信息已更改，请重新登录。", 401)
            db.execute("DELETE FROM admins")
            self.record(db, "credentials")

    def record(self, db, action, phone="", platform="", success=True):
        # Only allow fixed event labels, a platform enum and an already masked number.
        masked = None
        if isinstance(phone, str) and re.fullmatch(r"1[3-9][0-9]{9}", phone):
            masked = self.encrypt(phone[:3] + "****" + phone[-4:])
        if platform not in ("windows", "android"):
            platform = ""
        event = db.execute("INSERT INTO audit(ts,masked_enc,action,platform,success) VALUES(?,?,?,?,?)",
                           (int(time.time()), masked, EVENTS[action], platform, int(success)))
        db.execute("DELETE FROM audit WHERE id<=?", (event.lastrowid - AUDIT_LIMIT,))

    def audit(self, action, phone="", platform="", success=True):
        with self.connection(True) as db:
            self.record(db, action, phone, platform, success)

    def start_admin(self, revision=None):
        sid = secrets.token_urlsafe(32)
        with self.connection(True) as db:
            if revision is not None and not db.execute(
                    "SELECT 1 FROM administrator WHERE revision=?", (revision,)).fetchone():
                raise Refused("管理员信息已更改，请重新登录。", 401)
            db.execute("INSERT INTO admins VALUES(?,?)", (self.tag("admin", sid), int(time.time()) + ADMIN_TTL))
            self.record(db, "admin_login")
        return sid

    def is_admin(self, sid):
        if not sid:
            return False
        with self.connection() as db:
            return db.execute("SELECT 1 FROM admins WHERE token=? AND expires>?",
                              (self.tag("admin", sid), int(time.time()))).fetchone() is not None

    def stop_admin(self, sid):
        with self.connection(True) as db:
            if db.execute("DELETE FROM admins WHERE token=?", (self.tag("admin", sid),)).rowcount:
                self.record(db, "admin_logout")

    def login(self, data):
        try:
            return self._login(data)
        except Refused:
            self.audit("login", data.get("phone"), data.get("platform"), False)
            raise

    def _login(self, data):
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
            user = db.execute("""SELECT * FROM accounts WHERE phone_tag=? AND enabled=1
                                 AND (expires_at=0 OR expires_at>?)""",
                              (self.tag("phone", phone), now)).fetchone()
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
                if user["expires_at"]:
                    expires = min(expires, user["expires_at"])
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
                self.record(db, "login", phone, platform)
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
            found = db.execute("""SELECT d.*, a.phone_enc, a.expires_at FROM devices d JOIN accounts a ON a.id=d.account
                               WHERE token=? AND expires>? AND enabled=1 AND (a.expires_at=0 OR a.expires_at>?)""",
                               (self.tag("token", auth[1]), now, now)).fetchone()
            if not found or not hmac.compare_digest(found["fingerprint"],
                                                    self.tag(f"device:{found['account']}", identity)):
                raise Refused(BAD_SESSION, 401)
            if logout:
                db.execute("UPDATE devices SET token=NULL,expires=0 WHERE id=?", (found["id"],))
                self.record(db, "client_logout", self.decrypt(found["phone_enc"]), found["platform"])
                return {"ok": True}
            if found["seen"] + 60 <= now:
                db.execute("UPDATE devices SET seen=? WHERE id=?", (now, found["id"]))
            return {"phone": self.decrypt(found["phone_enc"]),
                    "expiresAt": min(found["expires"], found["expires_at"] or found["expires"])}

    def authorize(self, raw, note="", expires=""):
        phone = phone_number(raw)
        added = self._add([phone], note, expires, "authorize")
        if not added:
            raise Refused("该手机号已存在，可查找后启用或生成登录码。", 409)

    def batch(self, phones, note="", expires=""):
        if not isinstance(phones, str):
            raise Refused("请每行输入一个手机号。")
        lines = [line.strip() for line in phones.splitlines() if line.strip()]
        if not 1 <= len(lines) <= 100:
            raise Refused("每批请输入 1 至 100 个手机号，每行一个。")
        for i, phone in enumerate(lines, 1):
            if not re.fullmatch(r"1[3-9][0-9]{9}", phone):
                raise Refused(f"第 {i} 个手机号格式不正确，本批未添加。")
        return self._add(dict.fromkeys(lines), note, expires, "batch")

    def _add(self, phones, note, expires, action):
        note, until = clean_note(note), deadline(expires)
        added = 0
        with self.connection(True) as db:
            for phone in phones:
                cur = db.execute("""INSERT INTO accounts(phone_tag,phone_enc,created,note_enc,expires_at)
                                  VALUES(?,?,?,?,?) ON CONFLICT(phone_tag) DO NOTHING""",
                                 (self.tag("phone", phone), self.encrypt(phone), int(time.time()),
                                  self.encrypt(note) if note else None, until))
                added += cur.rowcount
                self.record(db, action, phone, success=bool(cur.rowcount))
        return added

    def manage(self, uid, action, device=None, confirm="", note=None, expires=None, days=None):
        phone, platform = "", ""
        try:
            with self.connection(True) as db:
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
                code = self._manage(db, user, action, device, confirm, note, expires, days)
                self.record(db, action, phone, platform)
                return code
        except Refused:
            if action in EVENTS:
                self.audit(action, phone, platform, False)
            raise

    def _manage(self, db, user, action, device, confirm, note, expires, days):
        now, uid = int(time.time()), user["id"]
        if action == "issue":
            if not user["enabled"]:
                raise Refused("请先启用该手机号。", 409)
            if user["expires_at"] and user["expires_at"] <= now:
                raise Refused("授权已到期，请先延长有效期。", 409)
            if user["locked_until"] > now:
                raise Refused("登录已锁定，解锁后才能生成新码。", 409)
            code = f"{secrets.randbelow(100_000_000):08d}"
            until = min(now + CODE_TTL, user["expires_at"] or now + CODE_TTL)
            db.execute("UPDATE accounts SET otp=?,otp_until=?,failures=0 WHERE id=?",
                       (self.tag(f"code:{uid}", code), until, uid))
            return code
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
            # Never resurrect an old session or unused code by extending the account later.
            if until and until <= now:
                db.execute("UPDATE accounts SET otp=NULL,otp_until=0 WHERE id=?", (uid,))
                db.execute("UPDATE devices SET token=NULL,expires=0 WHERE account=?", (uid,))
            elif until:
                db.execute("UPDATE accounts SET otp_until=MIN(otp_until,?) WHERE id=?", (until, uid))
                db.execute("UPDATE devices SET expires=MIN(expires,?) WHERE account=?", (until, uid))
        elif action in ("disable", "enable", "revoke", "unlock", "logout_all"):
            if action in ("disable", "enable"):
                db.execute("UPDATE accounts SET enabled=? WHERE id=?", (action == "enable", uid))
            if action == "unlock":
                db.execute("UPDATE accounts SET locked_until=0,failures=0 WHERE id=?", (uid,))
            if action in ("disable", "logout_all"):
                db.execute("UPDATE devices SET token=NULL,expires=0 WHERE account=?", (uid,))
            db.execute("UPDATE accounts SET otp=NULL,otp_until=0 WHERE id=?", (uid,))
        elif action == "unbind":
            # Keep a still-valid code usable after an over-limit device was refused.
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
            COUNT(CASE WHEN locked_until>:now THEN 1 END) AS locked,
            (SELECT COUNT(*) FROM devices WHERE slot=2 AND account IN
                (SELECT account FROM devices WHERE slot=1)) AS full
            FROM accounts""", {"now": now, "soon": now + WEEK}).fetchone()
        devices = db.execute("""SELECT COUNT(*) AS devices,
            COUNT(CASE WHEN expires>? THEN 1 END) AS sessions,
            COUNT(CASE WHEN platform='windows' THEN 1 END) AS windows,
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
                    locked=row["locked_until"] > now, code_until=row["otp_until"], devices=[])

    def overview(self, query="", page=1, uid=None, filter="all", view="accounts"):
        now = int(time.time())
        query = clean_note(query)
        filters = {
            "all": "1", "enabled": "a.enabled=1 AND (a.expires_at=0 OR a.expires_at>:now)",
            "disabled": "a.enabled=0", "expired": "a.expires_at>0 AND a.expires_at<=:now",
            "expiring": "a.enabled=1 AND a.expires_at>:now AND a.expires_at<=:soon",
            "full": "(SELECT COUNT(*) FROM devices WHERE account=a.id)=2", "locked": "a.locked_until>:now",
        }
        if filter not in filters or view not in ("accounts", "devices", "logs", "settings"):
            raise Refused("筛选条件不正确。")
        accounts, devices, logs = [], [], []
        page = max(1, min(page, 100000))
        offset = (page - 1) * PAGE_SIZE
        matched = 0
        with self.connection() as db:
            db.execute("BEGIN")
            totals = self._totals(db, now)
            admin = db.execute("SELECT username_enc FROM administrator WHERE id=1").fetchone()
            username = self.decrypt(admin[0]) if admin else ""
            if view == "logs":
                matched = db.execute("SELECT count(*) FROM audit").fetchone()[0]
                for row in db.execute("SELECT * FROM audit ORDER BY id DESC LIMIT ? OFFSET ?", (PAGE_SIZE, offset)):
                    logs.append(dict(time=row["ts"], action=row["action"], success=bool(row["success"]),
                                     result="成功" if row["success"] else "失败",
                                     phone=self.decrypt(row["masked_enc"]) if row["masked_enc"] else "—",
                                     device=row["platform"].capitalize() or "—"))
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
                    totals=totals, query=query, filter=filter, now=now, page=page, pages=pages,
                    matched=matched, more=page < pages)
