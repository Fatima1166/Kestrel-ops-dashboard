"""Kestrel Ops backend: Flask + SQLite (multi-user, Google OAuth 2.0 PKCE only).
Run: python backend/app.py  (http://127.0.0.1:5000)
"""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from flask import Flask, g, jsonify, redirect, request, send_from_directory, session
from werkzeug.security import generate_password_hash

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
DIST = ROOT / "dist"
TABLES = ("products", "vendors", "orders")

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_ISSUERS = ("https://accounts.google.com", "accounts.google.com")


def _load_dotenv(path):
    """Minimal .env loader so Google OAuth works without extra pip dependencies."""
    if not path.is_file():
        return
    try:
        for raw in path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            if not key or key in os.environ:
                continue
            val = val.strip()
            if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
                val = val[1:-1]
            os.environ[key] = val
    except OSError:
        pass


_load_dotenv(ROOT / ".env")
_load_dotenv(BASE / ".env")

DB_PATH = os.environ.get("OPS_DB", str(BASE / "ops.db"))
app = Flask(__name__, static_folder=None)


def _utc_now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _env_flag(name):
    return os.environ.get(name, "").strip().lower() in ("1", "true", "yes")


def _google_creds():
    cid = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
    secret = os.environ.get("GOOGLE_CLIENT_SECRET", "").strip()
    return cid, secret


def _google_enabled():
    cid, secret = _google_creds()
    return bool(cid and secret)


def _app_base_url():
    explicit = os.environ.get("APP_BASE_URL", "").strip().rstrip("/")
    if explicit:
        return explicit
    scheme = request.scheme
    if _env_flag("OPS_TRUST_PROXY"):
        proto = request.headers.get("X-Forwarded-Proto", "").split(",")[0].strip()
        if proto in ("http", "https"):
            scheme = proto
    return f"{scheme}://{request.host}"


def _google_redirect_uri():
    explicit = os.environ.get("GOOGLE_REDIRECT_URI", "").strip()
    if explicit:
        return explicit
    return f"{_app_base_url()}/api/auth/google/callback"


def _safe_next_path(value, default="/dashboard"):
    if not isinstance(value, str):
        return default
    v = value.strip()
    if not v.startswith("/") or v.startswith("//") or "\\" in v:
        return default
    return v


def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


@app.teardown_appcontext
def close_db(_):
    d = g.pop("db", None)
    if d:
        d.close()


def _columns(conn, table):
    return {r[1] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}


def _create_users_table(conn):
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE,
            display_name TEXT NOT NULL,
            avatar_url TEXT,
            password_hash TEXT,
            auth_provider TEXT NOT NULL DEFAULT 'google',
            google_sub TEXT UNIQUE,
            email_verified INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        )
        """
    )


def _create_entity_table(conn, table):
    conn.execute(
        f"""
        CREATE TABLE IF NOT EXISTS {table} (
            user_id INTEGER NOT NULL,
            id TEXT NOT NULL,
            pos INTEGER NOT NULL,
            data TEXT NOT NULL,
            PRIMARY KEY (user_id, id),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
        """
    )
    conn.execute(f"CREATE INDEX IF NOT EXISTS idx_{table}_user_pos ON {table} (user_id, pos)")


def init_db():
    Path(DB_PATH).resolve().parent.mkdir(parents=True, exist_ok=True)
    seed_user = os.environ.get("OPS_ADMIN_USER", "admin").strip() or "admin"
    seed_password = os.environ.get("OPS_ADMIN_PASSWORD", "ops@2026")
    now = _utc_now()
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    try:
        c.execute("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
        existing_tables = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}

        with c:
            if "users" not in existing_tables:
                _create_users_table(c)
            elif "id" not in _columns(c, "users"):
                # Upgrade legacy v1.2 single-admin users table without losing any data.
                c.execute("ALTER TABLE users RENAME TO users_legacy")
                _create_users_table(c)
                legacy_rows = c.execute("SELECT username, password_hash FROM users_legacy").fetchall()
                for row in legacy_rows:
                    c.execute(
                        """
                        INSERT INTO users (username, email, display_name, avatar_url, password_hash, auth_provider, google_sub, email_verified, created_at)
                        VALUES (?, NULL, ?, NULL, ?, 'local', NULL, 1, ?)
                        """,
                        (row["username"], row["username"], row["password_hash"], now),
                    )
                c.execute("DROP TABLE users_legacy")
            elif "email_verified" not in _columns(c, "users"):
                c.execute("ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1")

            if not c.execute("SELECT 1 FROM meta WHERE key='secret'").fetchone():
                c.execute("INSERT INTO meta VALUES ('secret', ?)", (secrets.token_hex(32),))

            # Ensure existing legacy entity tables have an owner row to attach to.
            legacy_needs_owner = any(
                t in existing_tables and "user_id" not in _columns(c, t) for t in TABLES
            )
            if legacy_needs_owner and not c.execute("SELECT 1 FROM users LIMIT 1").fetchone():
                c.execute(
                    """
                    INSERT INTO users (username, email, display_name, avatar_url, password_hash, auth_provider, google_sub, email_verified, created_at)
                    VALUES (?, NULL, ?, NULL, ?, 'local', NULL, 1, ?)
                    """,
                    (seed_user, seed_user, generate_password_hash(seed_password), now),
                )

            owner_row = c.execute("SELECT id FROM users WHERE LOWER(username)=LOWER(?)", (seed_user,)).fetchone()
            if not owner_row:
                owner_row = c.execute("SELECT id FROM users ORDER BY id LIMIT 1").fetchone()
            owner_id = owner_row["id"] if owner_row else None

            for t in TABLES:
                if t not in existing_tables:
                    _create_entity_table(c, t)
                elif "user_id" not in _columns(c, t):
                    c.execute(f"ALTER TABLE {t} RENAME TO {t}_legacy")
                    _create_entity_table(c, t)
                    legacy_data = c.execute(f"SELECT id, pos, data FROM {t}_legacy").fetchall()
                    if owner_id is not None and legacy_data:
                        c.executemany(
                            f"INSERT INTO {t} (user_id, id, pos, data) VALUES (?, ?, ?, ?)",
                            [(owner_id, r["id"], r["pos"], r["data"]) for r in legacy_data],
                        )
                    c.execute(f"DROP TABLE {t}_legacy")
                else:
                    c.execute(f"CREATE INDEX IF NOT EXISTS idx_{t}_user_pos ON {t} (user_id, pos)")

        c.execute("PRAGMA foreign_keys = ON")
        secret = c.execute("SELECT value FROM meta WHERE key='secret'").fetchone()[0]
    finally:
        c.close()
    return secret


app.secret_key = init_db()
app.config.update(
    MAX_CONTENT_LENGTH=16 * 1024 * 1024,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=_env_flag("OPS_SECURE_COOKIE"),
    PERMANENT_SESSION_LIFETIME=timedelta(hours=12),
)


def _serialize_user(row):
    return {
        "id": row["id"],
        "username": row["username"],
        "email": row["email"],
        "displayName": row["display_name"] or row["username"],
        "avatarUrl": row["avatar_url"],
        "provider": row["auth_provider"] or "google",
        "emailVerified": bool(row["email_verified"]),
        "createdAt": row["created_at"],
    }


def _current_user():
    if hasattr(g, "user"):
        return g.user
    uid = session.get("user_id")
    row = None
    if isinstance(uid, int):
        row = db().execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    g.user = row
    return row


def authed(fn):
    def wrapper(*a, **k):
        if not _current_user():
            return jsonify(error="Not signed in"), 401
        return fn(*a, **k)

    wrapper.__name__ = fn.__name__
    return wrapper


def _unique_username(conn, base):
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "", (base or "user").lower()).strip("._-")
    if len(cleaned) < 3:
        cleaned = (cleaned + "ops")[:3]
    cleaned = cleaned[:26]
    candidate = cleaned
    n = 1
    while conn.execute("SELECT 1 FROM users WHERE LOWER(username)=LOWER(?)", (candidate,)).fetchone():
        n += 1
        candidate = f"{cleaned[:24]}{n}"
    return candidate


def _validate_state(body):
    if not isinstance(body, dict):
        return None, "Invalid state payload"
    cleaned = {}
    for t in TABLES:
        rows = body.get(t)
        if not isinstance(rows, list):
            return None, f"Invalid {t} list"
        seen = set()
        packed = []
        for i, item in enumerate(rows):
            if not isinstance(item, dict):
                return None, f"Invalid entry in {t} at index {i}"
            item_id = item.get("id")
            if not isinstance(item_id, str) or not item_id.strip():
                return None, f"Missing id in {t} at index {i}"
            if item_id in seen:
                return None, f"Duplicate id '{item_id}' in {t}"
            seen.add(item_id)
            try:
                encoded = json.dumps(item, separators=(",", ":"))
            except (TypeError, ValueError):
                return None, f"Non-serializable entry in {t} at index {i}"
            packed.append((item_id, i, encoded))
        cleaned[t] = packed
    return cleaned, None


def _decode_jwt_payload(jwt_token):
    parts = jwt_token.split(".")
    if len(parts) != 3:
        raise ValueError("Malformed ID token")
    payload_b64 = parts[1]
    padded = payload_b64 + "=" * (-len(payload_b64) % 4)
    return json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))


@app.get("/api/session")
def get_session():
    u = _current_user()
    return jsonify(
        user=_serialize_user(u) if u else None,
        googleEnabled=_google_enabled(),
    )


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@app.patch("/api/account")
@authed
def update_account():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify(error="Invalid payload"), 400
    display_name = str(body.get("displayName") or "").strip()
    if not display_name or len(display_name) > 60:
        return jsonify(error="Display name must be between 1 and 60 characters."), 400
    d = db()
    with d:
        d.execute("UPDATE users SET display_name=? WHERE id=?", (display_name, g.user["id"]))
    row = d.execute("SELECT * FROM users WHERE id=?", (g.user["id"],)).fetchone()
    return jsonify(user=_serialize_user(row))


@app.get("/api/auth/google")
def google_start():
    client_id, _ = _google_creds()
    if not _google_enabled():
        if request.args.get("format") == "json":
            return jsonify(error="Google OAuth is not configured on this server yet."), 503
        return redirect("/?error=google_not_configured")

    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    code_verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    code_challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")

    redirect_uri = _google_redirect_uri()
    session["oauth_state"] = state
    session["oauth_nonce"] = nonce
    session["oauth_verifier"] = code_verifier
    session["oauth_redirect_uri"] = redirect_uri
    session["oauth_next"] = _safe_next_path(request.args.get("next", "/dashboard"))

    params = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "nonce": nonce,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }
    return redirect(f"{GOOGLE_AUTH_URL}?{urllib.parse.urlencode(params)}")


@app.get("/api/auth/google/callback")
def google_callback():
    if request.args.get("error"):
        print(f"[GOOGLE OAUTH] Provider returned error: {request.args.get('error')}")
        return redirect("/?error=google_cancelled")

    expected_state = session.pop("oauth_state", None)
    expected_nonce = session.pop("oauth_nonce", None)
    code_verifier = session.pop("oauth_verifier", None)
    redirect_uri = session.pop("oauth_redirect_uri", None) or _google_redirect_uri()
    next_path = _safe_next_path(session.pop("oauth_next", "/dashboard"))

    returned_state = request.args.get("state", "")
    code = request.args.get("code", "")
    if not expected_state or not returned_state or not hmac.compare_digest(expected_state, returned_state):
        return redirect("/?error=google_state")
    if not code or not code_verifier:
        return redirect("/?error=google_failed")

    client_id, client_secret = _google_creds()
    if not (client_id and client_secret):
        return redirect("/?error=google_not_configured")

    form_data = urllib.parse.urlencode(
        {
            "code": code,
            "client_id": client_id,
            "client_secret": client_secret,
            "redirect_uri": redirect_uri,
            "grant_type": "authorization_code",
            "code_verifier": code_verifier,
        }
    ).encode("utf-8")

    try:
        req = urllib.request.Request(
            GOOGLE_TOKEN_URL,
            data=form_data,
            headers={
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=12) as resp:
            tokens = json.loads(resp.read().decode("utf-8"))
        id_token = tokens.get("id_token")
        if not id_token:
            print("[GOOGLE OAUTH] Token response missing id_token.")
            return redirect("/?error=google_failed")
        # id_token comes directly from Google's TLS token endpoint (OIDC Core §3.1.3.7).
        claims = _decode_jwt_payload(id_token)
    except urllib.error.HTTPError as exc:
        err_code = "unknown"
        try:
            err_body = json.loads(exc.read().decode("utf-8"))
            err_code = err_body.get("error", err_code)
        except Exception:
            pass
        print(f"[GOOGLE OAUTH] Token exchange failed ({exc.code}: {err_code}) for redirect_uri={redirect_uri}")
        return redirect("/?error=google_failed")
    except (urllib.error.URLError, ValueError, KeyError, json.JSONDecodeError, TimeoutError) as exc:
        print(f"[GOOGLE OAUTH] Callback error: {exc}")
        return redirect("/?error=google_failed")

    if claims.get("iss") not in GOOGLE_ISSUERS:
        return redirect("/?error=google_failed")
    if claims.get("aud") != client_id:
        return redirect("/?error=google_failed")
    if int(claims.get("exp") or 0) < int(time.time()) - 30:
        return redirect("/?error=google_failed")
    if not expected_nonce or not hmac.compare_digest(str(claims.get("nonce") or ""), expected_nonce):
        return redirect("/?error=google_state")

    verified = claims.get("email_verified")
    email = str(claims.get("email") or "").strip().lower()
    sub = str(claims.get("sub") or "").strip()
    if not sub or not email or not (verified is True or str(verified).lower() == "true"):
        return redirect("/?error=google_email")

    name = str(claims.get("name") or "").strip()[:60]
    picture = str(claims.get("picture") or "").strip()
    if picture and not picture.startswith("https://"):
        picture = None

    d = db()
    with d:
        row = d.execute("SELECT * FROM users WHERE google_sub=?", (sub,)).fetchone()
        if row:
            d.execute(
                "UPDATE users SET avatar_url=COALESCE(?, avatar_url), email=COALESCE(email, ?), email_verified=1 WHERE id=?",
                (picture, email, row["id"]),
            )
            user_id = row["id"]
        else:
            by_email = d.execute("SELECT * FROM users WHERE email IS NOT NULL AND LOWER(email)=LOWER(?)", (email,)).fetchone()
            if by_email:
                d.execute(
                    "UPDATE users SET google_sub=?, avatar_url=COALESCE(?, avatar_url), auth_provider='google', email_verified=1 WHERE id=?",
                    (sub, picture, by_email["id"]),
                )
                user_id = by_email["id"]
            else:
                username = _unique_username(d, email.split("@", 1)[0])
                final_name = name or username
                cur = d.execute(
                    """
                    INSERT INTO users (username, email, display_name, avatar_url, password_hash, auth_provider, google_sub, email_verified, created_at)
                    VALUES (?, ?, ?, ?, NULL, 'google', ?, 1, ?)
                    """,
                    (username, email, final_name, picture, sub, _utc_now()),
                )
                user_id = cur.lastrowid

    session.clear()
    session.permanent = True
    session["user_id"] = user_id
    return redirect(next_path)


@app.get("/api/state")
@authed
def get_state():
    uid = g.user["id"]
    out = {}
    for t in TABLES:
        out[t] = [
            json.loads(r["data"])
            for r in db().execute(f"SELECT data FROM {t} WHERE user_id=? ORDER BY pos", (uid,))
        ]
    return jsonify(out)


@app.put("/api/state")
@authed
def put_state():
    uid = g.user["id"]
    body = request.get_json(silent=True)
    packed, err = _validate_state(body)
    if err:
        return jsonify(error=err), 400
    d = db()
    with d:
        for t in TABLES:
            d.execute(f"DELETE FROM {t} WHERE user_id=?", (uid,))
            d.executemany(
                f"INSERT INTO {t} (user_id, id, pos, data) VALUES (?, ?, ?, ?)",
                [(uid, item_id, pos, encoded) for (item_id, pos, encoded) in packed[t]],
            )
    return jsonify(ok=True)


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def spa(path):
    if path.startswith("api/"):
        return jsonify(error="Not found"), 404
    if path and (DIST / path).is_file():
        return send_from_directory(DIST, path)
    return send_from_directory(DIST, "index.html")


if __name__ == "__main__":
    print(f"Google OAuth: {'CONFIGURED' if _google_enabled() else 'NOT CONFIGURED (set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in .env)'}")
    app.run(host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", 5000)))
