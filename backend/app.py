"""Ledgerline backend: Flask + SQLite. Run: python backend/app.py  (http://127.0.0.1:5000)"""
import json, os, secrets, sqlite3, time
from datetime import timedelta
from pathlib import Path
from flask import Flask, g, jsonify, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

BASE = Path(__file__).resolve().parent
DB_PATH = os.environ.get("OPS_DB", str(BASE / "ops.db"))
DIST = BASE.parent / "dist"
TABLES = ("products", "vendors", "orders")
FAILS = {}  # ip -> [timestamps]; basic brute-force throttle

app = Flask(__name__, static_folder=None)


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
    c = sqlite3.connect(DB_PATH)
    c.execute("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    c.execute("CREATE TABLE IF NOT EXISTS users (username TEXT PRIMARY KEY, password_hash TEXT NOT NULL)")
    for t in TABLES:
        c.execute(f"CREATE TABLE IF NOT EXISTS {t} (id TEXT PRIMARY KEY, pos INTEGER NOT NULL, data TEXT NOT NULL)")
    if not c.execute("SELECT 1 FROM meta WHERE key='secret'").fetchone():
        c.execute("INSERT INTO meta VALUES ('secret', ?)", (secrets.token_hex(32),))
    if not c.execute("SELECT 1 FROM users WHERE username='admin'").fetchone():
        # Passwords are never stored in plain text: salted scrypt hash only.
        c.execute("INSERT INTO users VALUES ('admin', ?)", (generate_password_hash("ops@2026"),))
    secret = c.execute("SELECT value FROM meta WHERE key='secret'").fetchone()[0]
    c.commit()
    c.close()
    return secret


app.secret_key = init_db()
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax", PERMANENT_SESSION_LIFETIME=timedelta(hours=12))


def authed(fn):
    def wrapper(*a, **k):
        if not session.get("user"):
            return jsonify(error="Not signed in"), 401
        return fn(*a, **k)
    wrapper.__name__ = fn.__name__
    return wrapper


@app.get("/api/session")
def get_session():
    return jsonify(user=session.get("user"))


@app.post("/api/login")
def login():
    ip, now = request.remote_addr, time.time()
    FAILS[ip] = [t for t in FAILS.get(ip, []) if now - t < 60]
    if len(FAILS[ip]) >= 5:
        return jsonify(error="Too many attempts. Try again in a minute."), 429
    body = request.get_json(silent=True) or {}
    row = db().execute("SELECT password_hash FROM users WHERE username=?", (str(body.get("username", "")).strip(),)).fetchone()
    ok = bool(row) and check_password_hash(row["password_hash"], str(body.get("password", "")))
    if not ok:
        FAILS[ip].append(now)
        return jsonify(error="Invalid username or password"), 401
    FAILS.pop(ip, None)
    session.clear()
    session.permanent = True
    session["user"] = body["username"].strip()
    return jsonify(user=session["user"])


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
    body = request.get_json(silent=True) or {}
    if not all(isinstance(body.get(t), list) for t in TABLES):
        return jsonify(error="Invalid state"), 400
    d = db()
    with d:  # one transaction: all three tables swap together
        for t in TABLES:
            d.execute(f"DELETE FROM {t}")
            d.executemany(f"INSERT OR REPLACE INTO {t} VALUES (?,?,?)",
                          [(str(x.get("id")), i, json.dumps(x, separators=(",", ":"))) for i, x in enumerate(body[t])])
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
    app.run(host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", 5000)))
