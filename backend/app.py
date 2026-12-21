"""Kestrel Ops backend: Flask + SQLite. Run: python backend/app.py  (http://127.0.0.1:5000)"""
import json
import os
import secrets
import sqlite3
import time
from datetime import timedelta
from pathlib import Path
from flask import Flask, g, jsonify, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

BASE = Path(__file__).resolve().parent
DB_PATH = os.environ.get("OPS_DB", str(BASE / "ops.db"))
DIST = BASE.parent / "dist"
TABLES = ("products", "vendors", "orders")
FAIL_WINDOW = 60
MAX_FAILS = 5
MAX_TRACKED_IPS = 2048
FAILS = {}  # ip -> [timestamps]; in-memory brute-force throttle

app = Flask(__name__, static_folder=None)


def _prune_fails(now):
    stale = [ip for ip, ts in FAILS.items() if not ts or now - ts[-1] >= FAIL_WINDOW]
    for ip in stale:
        del FAILS[ip]
    # Guard against unbounded memory growth under rotating source IPs.
    if len(FAILS) > MAX_TRACKED_IPS:
        for ip in list(FAILS.keys())[: len(FAILS) - MAX_TRACKED_IPS]:
            del FAILS[ip]


def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_):
    d = g.pop("db", None)
    if d:
        d.close()


def init_db():
    Path(DB_PATH).resolve().parent.mkdir(parents=True, exist_ok=True)
    seed_user = os.environ.get("OPS_ADMIN_USER", "admin").strip() or "admin"
    seed_password = os.environ.get("OPS_ADMIN_PASSWORD", "ops@2026")
    c = sqlite3.connect(DB_PATH)
    try:
        c.execute("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
        c.execute("CREATE TABLE IF NOT EXISTS users (username TEXT PRIMARY KEY, password_hash TEXT NOT NULL)")
        for t in TABLES:
            c.execute(f"CREATE TABLE IF NOT EXISTS {t} (id TEXT PRIMARY KEY, pos INTEGER NOT NULL, data TEXT NOT NULL)")
        if not c.execute("SELECT 1 FROM meta WHERE key='secret'").fetchone():
            c.execute("INSERT INTO meta VALUES ('secret', ?)", (secrets.token_hex(32),))
        if not c.execute("SELECT 1 FROM users LIMIT 1").fetchone():
            # Passwords are never stored in plain text: salted scrypt hash only.
            c.execute("INSERT INTO users VALUES (?, ?)", (seed_user, generate_password_hash(seed_password)))
        secret = c.execute("SELECT value FROM meta WHERE key='secret'").fetchone()[0]
        c.commit()
    finally:
        c.close()
    return secret


def _env_flag(name):
    return os.environ.get(name, "").strip().lower() in ("1", "true", "yes")


app.secret_key = init_db()
app.config.update(
    MAX_CONTENT_LENGTH=16 * 1024 * 1024,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=_env_flag("OPS_SECURE_COOKIE"),
    PERMANENT_SESSION_LIFETIME=timedelta(hours=12),
)


def authed(fn):
    def wrapper(*a, **k):
        if not session.get("user"):
            return jsonify(error="Not signed in"), 401
        return fn(*a, **k)

    wrapper.__name__ = fn.__name__
    return wrapper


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


@app.get("/api/session")
def get_session():
    return jsonify(user=session.get("user"))


@app.post("/api/login")
def login():
    ip = request.remote_addr or "unknown"
    now = time.time()
    _prune_fails(now)
    recent = [t for t in FAILS.get(ip, []) if now - t < FAIL_WINDOW]
    if recent:
        FAILS[ip] = recent
    else:
        FAILS.pop(ip, None)
    if len(recent) >= MAX_FAILS:
        return jsonify(error="Too many attempts. Try again in a minute."), 429
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        body = {}
    username = str(body.get("username") or "").strip()
    password = str(body.get("password") or "")
    row = db().execute("SELECT password_hash FROM users WHERE username=?", (username,)).fetchone()
    ok = bool(row) and check_password_hash(row["password_hash"], password)
    if not ok:
        FAILS.setdefault(ip, []).append(now)
        return jsonify(error="Invalid username or password"), 401
    FAILS.pop(ip, None)
    session.clear()
    session.permanent = True
    session["user"] = username
    return jsonify(user=username)


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@app.get("/api/state")
@authed
def get_state():
    out = {}
    for t in TABLES:
        out[t] = [json.loads(r["data"]) for r in db().execute(f"SELECT data FROM {t} ORDER BY pos")]
    return jsonify(out)


@app.put("/api/state")
@authed
def put_state():
    body = request.get_json(silent=True)
    packed, err = _validate_state(body)
    if err:
        return jsonify(error=err), 400
    d = db()
    with d:  # one transaction: all three tables swap together
        for t in TABLES:
            d.execute(f"DELETE FROM {t}")
            d.executemany(f"INSERT INTO {t} VALUES (?,?,?)", packed[t])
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
    if os.environ.get("OPS_ADMIN_PASSWORD", "ops@2026") == "ops@2026":
        print("WARNING: Using default seed password 'ops@2026' for new databases. Set OPS_ADMIN_PASSWORD to override.")
    app.run(host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", 5000)))
