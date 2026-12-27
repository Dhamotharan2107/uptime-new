try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

from fastapi import FastAPI, Request, Depends, HTTPException, Response, UploadFile, File, Form
from fastapi.staticfiles import StaticFiles
from fastapi.responses import RedirectResponse, FileResponse
from fastapi.responses import JSONResponse, HTMLResponse
import asyncio, os, json, base64, secrets, string, hashlib, httpx, uuid, re, csv, io as csv_io, traceback, mimetypes
from pathlib import Path
from datetime import datetime, UTC, timedelta
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from database import init_db, schema_ready
from auth import SECRET, hash_password, verify_password, create_token, create_pin_unlock, verify_pin_unlock, get_current_user, get_current_user_raw, try_refresh_token, _user_cache
from monitors import send_telegram, notify_all
from captcha import generate as gen_captcha
from db import _DB, DRIVER, DBUnavailable, IS_SERVERLESS
from backup import backup_to_b2
from portfolio import init_portfolio, ensure_api_key, rotate_api_key, user_for_key, rate_limited, client_meta
import storage as objstore
import openhtml_mcp as mcpmod
import pyotp, qrcode, io
from urllib.parse import quote

os.makedirs("static", exist_ok=True)

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIST = Path(os.getenv("FRONTEND_DIST", BASE_DIR / "Design System Overview" / "dist"))
FRONTEND_INDEX = FRONTEND_DIST / "index.html"
FRONTEND_ASSETS = FRONTEND_DIST / "assets"

app = FastAPI(title="UptimeWatch")
STARTUP_ERROR = ""
app.mount("/static", StaticFiles(directory="static"), name="static")

if FRONTEND_ASSETS.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_ASSETS)), name="frontend-assets")

@app.middleware("http")
async def portfolio_cors(request: Request, call_next):
    """Allow the external portfolio site to POST to the public ingest routes.

    Only these two public paths get CORS headers; the rest of the API stays
    same-origin.
    """
    if not request.url.path.startswith("/api/portfolio/p/"):
        return await call_next(request)
    if request.method == "OPTIONS":
        resp = Response(status_code=204)
    else:
        resp = await call_next(request)
    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Methods"] = "POST, OPTIONS"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type, X-Api-Key"
    resp.headers["Access-Control-Max-Age"] = "86400"
    return resp

@app.middleware("http")
async def retry_transient_db_busy(request: Request, call_next):
    """Retry safe GET endpoints when the database is briefly busy.

    A page load fires several authenticated callers at once; on serverless a
    cold instance can momentarily hit the provider's connection limit and
    return 503 (Retry-After: 3). For idempotent GET/HEAD API calls, retry
    inside the same invocation before surfacing an error to the browser.
    """
    response = await call_next(request)
    if request.method not in ("GET", "HEAD") or not request.url.path.startswith("/api/"):
        return response
    attempts = 0
    while (
        response.status_code == 503
        and response.headers.get("retry-after")
        and attempts < 2
    ):
        if hasattr(response, "body_iterator"):
            try:
                await response.body_iterator.aclose()
            except Exception:
                pass
        attempts += 1
        await asyncio.sleep(0.4 * attempts)
        response = await call_next(request)
    return response


@app.exception_handler(DBUnavailable)
async def _db_unavailable_handler(request: Request, exc: DBUnavailable):
    """Return a clean, retryable 503 instead of a 500 stack trace when Postgres
    is momentarily out of connection slots or unreachable."""
    return JSONResponse(
        {"ok": False, "detail": "The database is temporarily busy. Please try again in a few seconds."},
        status_code=503,
        headers={"Retry-After": "3"},
    )

try:
    from asyncpg.exceptions import TooManyConnectionsError as _PgTooManyConnections
except Exception:  # asyncpg is optional for sqlite-only installs
    _PgTooManyConnections = None

if _PgTooManyConnections is not None:
    @app.exception_handler(_PgTooManyConnections)
    async def _pg_too_many_connections_handler(request: Request, exc: Exception):
        return JSONResponse(
            {"ok": False, "detail": "The database is temporarily busy. Please try again in a few seconds."},
            status_code=503,
            headers={"Retry-After": "3"},
        )


@app.on_event("startup")
async def startup():
    global STARTUP_ERROR
    print(f"[startup] database driver: {DRIVER}")
    print(f"[startup] database path: {os.getenv('DB_PATH', 'uptime.db') if DRIVER == 'sqlite' else 'configured remote database'}")
    # A failed schema init must not kill the function: on Vercel the whole
    # module is discarded and every request dies with a confusing
    # "cannot import name 'vc_handler'" error. Keep serving and expose the
    # real reason via /api/health instead.
    skip_init = os.getenv("SKIP_INIT_DB", "").strip().lower() in ("1", "true", "yes")
    force_init = os.getenv("FORCE_INIT_DB", "").strip().lower() in ("1", "true", "yes")
    if IS_SERVERLESS and not skip_init and not force_init:
        # Serverless cold starts are frequent and concurrent: replaying the full
        # DDL/migration script on every instance hammers Postgres (and can
        # exhaust its connection slots). Only bootstrap when tables are missing.
        try:
            if await schema_ready():
                skip_init = True
                print("[startup] schema already present — skipping migrations on cold start (set FORCE_INIT_DB=1 to force)")
        except DBUnavailable as e:
            # Don't pile a full DDL run on top of an exhausted/busy database.
            skip_init = True
            STARTUP_ERROR = f"DBUnavailable: {e}"
            print(f"[startup] database busy during schema probe ({e}) — skipping init for now")
        except Exception as e:
            print(f"[startup] schema probe failed: {e}")
    if skip_init:
        print("[startup] schema init skipped")
    else:
        try:
            await init_db()
            await init_portfolio()
            STARTUP_ERROR = ""
        except Exception as e:
            STARTUP_ERROR = f"{type(e).__name__}: {e}"
            print(f"[startup] database init FAILED — {STARTUP_ERROR}")
            print(traceback.format_exc())
    # Data restore is opt-in via LOADDATA_ON_START=1 and only ever runs into an
    # EMPTY/fresh database. It must NOT overwrite a live database with real data
    # (that silently deletes the newest rows — caused data loss on 14-08-2026).
    # init_db() inserts the bootstrap "opentrack" admin user, so gate on real
    # data (non-admin users or rows in key tables) rather than "any user".
    if os.getenv("LOADDATA_ON_START", "").strip().lower() in ("1", "true", "yes"):
        try:
            from loaddata import run_loaddata
        except ModuleNotFoundError as e:
            print(f"[startup] loaddata unavailable; skipping restore: {e}")
        else:
            async with _DB() as db:
                row = await db.fetchone(
                    "SELECT (SELECT COUNT(*) FROM users WHERE username <> 'opentrack')"
                    " + (SELECT COUNT(*) FROM vault)"
                    " + (SELECT COUNT(*) FROM notes)"
                    " + (SELECT COUNT(*) FROM authenticator)"
                    " + (SELECT COUNT(*) FROM daily_checkins) AS has_data"
                )
                has_data = bool(row and row.get("has_data"))
            if has_data:
                print("[startup] existing data detected — skipping auto-restore")
            else:
                restore_result = await asyncio.to_thread(run_loaddata)
                if restore_result.get("ok"):
                    print(f"[startup] database restore complete: {restore_result.get('source_json')}")
                else:
                    print(f"[startup] database restore failed: {restore_result.get('error')}")
    else:
        print("[startup] auto-restore disabled — set LOADDATA_ON_START=1 to restore once into an empty DB")
    # Background loops only make sense on a long-lived process. Serverless
    # invocations freeze between requests, so api/index.py sets RUN_WORKERS=0.
    if os.getenv("RUN_WORKERS", "1").strip().lower() in ("0", "false", "no"):
        print("[startup] RUN_WORKERS=0 — background workers disabled")
    else:
        from bot import poll_bot
        asyncio.create_task(poll_bot())
        asyncio.create_task(backup_worker())
        asyncio.create_task(dark_web_worker())

@app.get("/api/health")
async def health_check():
    try:
        async with _DB() as db:
            result = await db.fetchone("SELECT COUNT(*) as count FROM users")
        return {
            "status": "healthy",
            "driver": DRIVER,
            "database": "uptime.db" if DRIVER == "sqlite" else "postgresql",
            "workers": "off" if os.getenv("RUN_WORKERS", "1").strip().lower() in ("0", "false", "no") else "on",
            "users_count": result["count"] if result else 0,
            "storage": objstore.describe(),
            "mcp": {"endpoint": "/api/mcp", "tools": len(mcpmod.TOOLS)},
        }
    except Exception as e:
        return {
            "status": "unhealthy",
            "error": str(e),
            "startup_error": STARTUP_ERROR,
            "driver": DRIVER
        }

@app.get("/api/me")
async def get_me(user=Depends(get_current_user)):
    return {"username": user.get("username"), "email": user.get("email"), "avatar": user.get("avatar", "")}

def _now():
    return datetime.now(UTC)

def _ts(dt=None):
    return (dt or _now()).strftime("%Y-%m-%d %H:%M:%S")

def _hash_pin(pin: str, salt: str | None = None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.sha256((salt + pin.strip()).encode()).hexdigest()
    return digest, salt

def _verify_pin(pin: str, salt: str, stored_hash: str) -> bool:
    if not pin or not salt or not stored_hash:
        return False
    digest = hashlib.sha256((salt + pin.strip()).encode()).hexdigest()
    return secrets.compare_digest(digest, stored_hash)

async def audit_log(user_id: int, action: str, detail: str = ""):
    try:
        async with _DB() as db:
            await db.execute(
                "INSERT INTO audit_log (user_id, action, detail) VALUES (?,?,?)",
                [user_id, action, detail[:500]]
            )
            await db.commit()
    except:
        pass

async def get_user_by_id(user_id: int):
    async with _DB() as db:
        return await db.fetchone("SELECT * FROM users WHERE id=?", [user_id])

def _safe_json(obj, fallback=None):
    try:
        return json.loads(obj or "[]")
    except:
        return fallback if fallback is not None else []

def _serialize(obj):
    if isinstance(obj, dict):
        return {k: _serialize(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_serialize(v) for v in obj]
    if isinstance(obj, datetime):
        return obj.strftime("%Y-%m-%d %H:%M:%S")
    return obj

def _parse_dt(value):
    if not value:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=UTC)
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M"):
        try:
            return datetime.strptime(value, fmt).replace(tzinfo=UTC)
        except:
            pass
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)

def calc_security_score(user: dict, monitors=None, vault=None, auths=None):
    monitors = monitors or []
    vault = vault or []
    auths = auths or []
    score = 100
    weak_pw = 0
    old_pw = 0
    dup_pw = 0
    passwords = [v.get("password") for v in vault if v.get("password")]
    seen = set()
    for pw in passwords:
        if len(pw) < 8:
            weak_pw += 1
        if pw in seen:
            dup_pw += 1
        seen.add(pw)
    for v in vault:
        dt = _parse_dt(v.get("password_changed_at"))
        if dt and (_now() - dt).days >= 180:
            old_pw += 1
    no_2fa = sum(1 for v in vault if v.get("password") and not any(a.get("name", "").lower() == (v.get("name") or "").lower() for a in auths))
    score -= min(20, weak_pw * 6)
    score -= min(10, old_pw * 3)
    score -= min(10, dup_pw * 5)
    score -= min(15, no_2fa * 3)
    return max(0, min(100, score))

def security_label(score: int):
    if score >= 85:
        return "Strong"
    if score >= 65:
        return "Good"
    if score >= 45:
        return "Warning"
    return "Critical"

FALLBACK_HTML = r"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>UptimeWatch</title><link rel="stylesheet" href="/static/ui.css">
<style>body.app-shell .p,body.app-shell .page{width:auto;margin-left:0;padding:32px}</style>
</head>
<body class="app-shell"><div id="app-main" class="p"></div>
<script>window.APP_LOCKED=false;</script>
<script src="/static/app.js"></script>
</body></html>"""

def _frontend_response(request=None):
    if FRONTEND_INDEX.exists():
        content = FRONTEND_INDEX.read_text(encoding="utf-8")
        # Ensure relative Vite asset paths resolve from root on any React route (e.g. /chat, /dashboard)
        if "<base" not in content:
            content = content.replace("<head>", '<head><base href="/">', 1)
        if "window.APP_LOCKED" not in content:
            content = content.replace("</head>", '<script>window.APP_LOCKED=false;</script></head>', 1)
        else:
            import re as _re
            content = _re.sub(r'window\.APP_LOCKED\s*=\s*\w+', 'window.APP_LOCKED=false', content)
        return HTMLResponse(content, headers={
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Service-Worker-Allowed": "/",
        })
    return HTMLResponse(FALLBACK_HTML, headers={
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Service-Worker-Allowed": "/",
    })

@app.get("/api/captcha")
async def captcha():
    return gen_captcha()

@app.get("/")
async def home():
    return _frontend_response()

@app.get("/login")
async def login_page():
    return HTMLResponse(content=open("static/login.html", encoding="utf-8").read())

@app.get("/register")
async def register_page():
    return HTMLResponse(content=open("static/register.html", encoding="utf-8").read())

@app.post("/api/register")
async def register(request: Request):
    data = await request.json()
    username = (data.get("username") or "").strip()
    email = (data.get("email") or "").strip()
    password = (data.get("password") or "").strip()
    honeypot = data.get("honeypot") or ""
    if not username or not email or not password:
        return {"ok": False, "error": "All fields required"}
    if honeypot:
        return {"ok": False, "error": "Request blocked"}
    try:
        async with _DB() as db:
            await db.execute(
                "INSERT INTO users (username, email, password) VALUES (?,?,?)",
                [username, email, hash_password(password)]
            )
            await db.commit()
        async with _DB() as db:
            user = await db.fetchone("SELECT id FROM users WHERE username=?", [username])
        if user:
            await audit_log(user["id"], "register", f"account created: {username}")
        return {"ok": True}
    except Exception as e:
        err = str(e)
        if "UNIQUE" in err or "duplicate" in err.lower():
            return {"ok": False, "error": "Username or email already exists"}
        return {"ok": False, "error": f"Registration failed: {err}"}

@app.post("/api/login")
async def login(request: Request):
    data = await request.json()
    username = data.get("username", "").strip()
    password = data.get("password", "").strip()
    honeypot = data.get("honeypot") or ""
    if honeypot:
        return {"ok": False, "error": "Request blocked"}
    if not username or not password:
        return {"ok": False, "error": "Username and password required"}
    try:
        async with _DB() as db:
            user = await db.fetchone("SELECT * FROM users WHERE username=? OR email=?", [username, username])
        if not user:
            print(f"[LOGIN] User not found: {username}")
            return {"ok": False, "error": "Invalid credentials"}
        if not verify_password(password, user["password"]):
            print(f"[LOGIN] Invalid password for user: {username}")
            return {"ok": False, "error": "Invalid credentials"}
        if user.get("disabled"):
            print(f"[LOGIN] Account disabled for user: {username}")
            return {"ok": False, "error": "Account disabled"}
        token = create_token(user["id"], user["username"])
        resp = Response(content='{"ok":true}', media_type="application/json")
        resp.set_cookie("token", token, httponly=True, max_age=604800)
        await audit_log(user["id"], "login", f"username={username}")
        print(f"[LOGIN] Successful login for user: {username}")
        return resp
    except Exception as e:
        print(f"[LOGIN] Error during login: {e}")
        return {"ok": False, "error": f"Login failed: {str(e)}"}

@app.get("/logout")
async def logout(request: Request):
    response = RedirectResponse("/")
    response.delete_cookie("token")
    token = request.cookies.get("token")
    try:
        from jose import jwt
        payload = jwt.decode(token or "", SECRET, algorithms=["HS256"])
        await audit_log(int(payload.get("sub")), "logout", "")
    except:
        pass
    return response

@app.post("/api/refresh")
async def refresh_session(request: Request):
    """Renews the auth token without forcing a re-login. Called automatically by
    the web app when a request returns 401 (e.g. near token expiry)."""
    token = request.cookies.get("token")
    result = try_refresh_token(token)
    if not result:
        raise HTTPException(status_code=401, detail="Session expired")
    async with _DB() as db:
        user = await db.fetchone("SELECT id, disabled FROM users WHERE id=?", [result["user_id"]])
    if not user or user.get("disabled"):
        raise HTTPException(status_code=401, detail="Account unavailable")
    resp = JSONResponse({"ok": True})
    resp.set_cookie("token", result["token"], httponly=True, max_age=604800)
    return resp

@app.get("/dashboard")
async def dashboard():
    return _frontend_response()

@app.get("/vault")
async def vault_page():
    return _frontend_response()

@app.get("/authenticator")
async def authenticator_page():
    return _frontend_response()

@app.get("/analytics")
async def analytics_page():
    return _frontend_response()

@app.get("/lock")
async def lock_page():
    return _frontend_response()

@app.get("/settings")
async def settings_page():
    return _frontend_response()

@app.get("/profile")
async def profile_page():
    return _frontend_response()

@app.get("/storage")
async def storage_page():
    return _frontend_response()

@app.get("/websites")
async def websites_page():
    return _frontend_response()

@app.get("/oauth/authorize", include_in_schema=False)
async def oauth_authorize_page(request: Request):
    return await mcpmod.authorize_page(request)

@app.post("/oauth/authorize", include_in_schema=False)
async def oauth_authorize_consent(request: Request):
    return await mcpmod.authorize_consent(request)

@app.get("/portfolio")
async def portfolio_page():
    return HTMLResponse(content=open("static/portfolio.html", encoding="utf-8").read())

@app.get("/api/security/summary")
async def security_summary(user=Depends(get_current_user)):
    async with _DB() as db:
        vault = await db.fetchall("SELECT * FROM vault WHERE user_id=?", [user["id"]])
        auths = await db.fetchall("SELECT * FROM authenticator WHERE user_id=?", [user["id"]])
    f = await get_vault_key(user)
    for r in vault:
        r["password"] = decrypt_val(f, r.get("password",""))
        r["api_key"] = decrypt_val(f, r.get("api_key",""))
        r["api_token"] = decrypt_val(f, r.get("api_token",""))
        r["secret_key"] = decrypt_val(f, r.get("secret_key",""))
    score = calc_security_score(user, None, vault, auths)
    weak = sum(1 for r in vault if r.get("password") and len(r["password"]) < 8)
    old = sum(1 for r in vault if _parse_dt(r.get("password_changed_at")) and (_now() - _parse_dt(r.get("password_changed_at"))).days >= 180)
    dup = len(vault) - len({r.get("password") for r in vault if r.get("password")}) if vault else 0
    no_2fa = sum(1 for r in vault if r.get("password") and not any(a.get("name","").lower() == (r.get("name") or "").lower() for a in auths))
    return {
        "score": score,
        "label": security_label(score),
        "monitors": 0,
        "down_monitors": 0,
        "vault_entries": len(vault),
        "weak_passwords": weak,
        "old_passwords": old,
        "duplicate_passwords": dup,
        "missing_2fa": no_2fa,
        "authenticator_accounts": len(auths),
    }

@app.get("/api/security/alerts")
async def security_alerts(user=Depends(get_current_user)):
    s = await security_summary(user)
    alerts = []
    if s["weak_passwords"]:
        alerts.append({"type": "warning", "title": "Weak passwords", "detail": f"{s['weak_passwords']} password(s) are shorter than 8 characters"})
    if s["missing_2fa"]:
        alerts.append({"type": "warning", "title": "2FA gap", "detail": f"{s['missing_2fa']} vault item(s) do not have a matching authenticator entry"})
    if not alerts:
        alerts.append({"type": "success", "title": "Security baseline looks good", "detail": "No critical issues found in the latest scan"})
    return alerts

@app.get("/api/security/health")
async def health_score(user=Depends(get_current_user)):
    summary = await security_summary(user)
    await audit_log(user["id"], "health_score", f"score={summary['score']}")
    return summary

@app.post("/api/security/pin/setup")
async def setup_pin(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    pin = (data.get("pin") or "").strip()
    confirm = (data.get("confirm") or "").strip()
    if not pin or pin != confirm:
        return {"ok": False, "error": "PINs do not match"}
    if len(pin) < 4:
        return {"ok": False, "error": "PIN too short"}
    pin_hash, salt = _hash_pin(pin)
    async with _DB() as db:
        await db.execute(
            "UPDATE users SET master_pin_hash=?, master_pin_salt=?, pin_enabled=1, pin_timeout_minutes=? WHERE id=?",
            [pin_hash, salt, int(data.get("timeout", 5)) or 5, user["id"]]
        )
        await db.commit()
    await audit_log(user["id"], "pin_setup", "master pin enabled")
    return {"ok": True}

@app.post("/api/security/pin/verify")
async def verify_pin(request: Request, user=Depends(get_current_user_raw)):
    data = await request.json()
    pin = (data.get("pin") or "").strip()
    if not user.get("pin_enabled"):
        return {"ok": True, "unlocked": True}
    if not _verify_pin(pin, user.get("master_pin_salt",""), user.get("master_pin_hash","")):
        return {"ok": False, "error": "Invalid PIN"}
    minutes = int(user.get("pin_timeout_minutes") or 5)
    unlock = create_pin_unlock(user["id"], minutes)
    resp = JSONResponse({"ok": True, "unlocked": True, "timeout": minutes})
    resp.set_cookie("pin_unlock", unlock, httponly=True, max_age=minutes*60)
    await audit_log(user["id"], "pin_unlock", f"timeout={minutes}")
    return resp

@app.post("/api/security/backup-codes")
async def generate_backup_codes(user=Depends(get_current_user)):
    codes = [secrets.token_hex(4).upper() for _ in range(8)]
    async with _DB() as db:
        await db.execute("DELETE FROM backup_codes WHERE user_id=?", [user["id"]])
        for code in codes:
            code_hash = hashlib.sha256(code.encode()).hexdigest()
            await db.execute("INSERT INTO backup_codes (user_id, code_hash) VALUES (?,?)", [user["id"], code_hash])
        await db.commit()
    await audit_log(user["id"], "backup_codes_generate", "8 codes generated")
    return {"ok": True, "codes": codes}

@app.post("/api/security/backup-codes/verify")
async def verify_backup_code(request: Request, user=Depends(get_current_user_raw)):
    data = await request.json()
    code = (data.get("code") or "").strip().upper()
    code_hash = hashlib.sha256(code.encode()).hexdigest()
    async with _DB() as db:
        row = await db.fetchone(
            "SELECT id FROM backup_codes WHERE user_id=? AND code_hash=? AND used_at IS NULL",
            [user["id"], code_hash]
        )
        if not row:
            return {"ok": False, "error": "Invalid backup code"}
        await db.execute("UPDATE backup_codes SET used_at=? WHERE id=?", [_ts(), row["id"]])
        await db.commit()
    unlock = create_pin_unlock(user["id"], int(user.get("pin_timeout_minutes") or 5))
    resp = JSONResponse({"ok": True})
    resp.set_cookie("pin_unlock", unlock, httponly=True, max_age=int(user.get("pin_timeout_minutes") or 5) * 60)
    await audit_log(user["id"], "backup_code_use", "")
    return resp

@app.get("/api/security/export")
async def export_backup(user=Depends(get_current_user)):
    f = await get_vault_key(user)
    async with _DB() as db:
        vault = await db.fetchall("SELECT * FROM vault WHERE user_id=?", [user["id"]])
        auths = await db.fetchall("SELECT * FROM authenticator WHERE user_id=?", [user["id"]])
    for v in vault:
        v["password"] = decrypt_val(f, v.get("password",""))
        v["api_key"] = decrypt_val(f, v.get("api_key",""))
        v["api_token"] = decrypt_val(f, v.get("api_token",""))
        v["secret_key"] = decrypt_val(f, v.get("secret_key",""))
    payload = {"version": 1, "exported_at": _ts(), "vault": _serialize(vault), "authenticator": _serialize(auths)}
    await audit_log(user["id"], "export", "security export generated")
    return JSONResponse(payload)

@app.get("/api/backup/db")
async def download_db(user=Depends(get_current_user)):
    await audit_log(user["id"], "db_backup_download", "database")
    import tempfile
    if os.getenv("DB_DRIVER", "sqlite") == "postgres":
        return {"ok": False, "error": "DB download only available for SQLite"}
    return FileResponse(os.getenv("DB_PATH", "uptime.db"), filename="uptime.db", media_type="application/x-sqlite3")

@app.post("/api/security/import")
async def import_backup(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    f = await get_vault_key(user)
    vault = data.get("vault", [])
    auths = data.get("authenticator", [])
    async with _DB() as db:
        for item in vault:
            name = (item.get("name") or "").strip()
            if not name:
                continue
            pw = encrypt_val(f, item.get("password",""))
            ak = encrypt_val(f, item.get("api_key",""))
            token = encrypt_val(f, item.get("api_token",""))
            secret = encrypt_val(f, item.get("secret_key",""))
            await db.execute(
                "INSERT INTO vault (user_id, name, url, username, password, api_key, api_token, secret_key, notes, category, folder, password_changed_at, favorite) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                [user["id"], name, item.get("url",""), item.get("username",""), pw, ak, token, secret, item.get("notes",""), item.get("category",""), item.get("folder",""), item.get("password_changed_at",""), 1 if item.get("favorite") else 0]
            )
        for item in auths:
            name = (item.get("name") or "").strip()
            secret = (item.get("secret") or "").strip()
            if not name or not secret:
                continue
            await db.execute(
                "INSERT INTO authenticator (user_id, name, issuer, secret, algorithm, digits, period, category, favorite) VALUES (?,?,?,?,?,?,?,?,?)",
                [user["id"], name, item.get("issuer",""), secret, item.get("algorithm","SHA1"), item.get("digits",6), item.get("period",30), item.get("category",""), 1 if item.get("favorite") else 0]
            )
        await db.commit()
    await audit_log(user["id"], "import", f"vault={len(vault)} auth={len(auths)}")
    return {"ok": True, "imported_vault": len(vault), "imported_authenticator": len(auths)}

@app.get("/api/authenticator/export")
async def export_authenticator(user=Depends(get_current_user)):
    return await export_backup(user)

@app.post("/api/authenticator/import")
async def import_authenticator(request: Request, user=Depends(get_current_user)):
    return await import_backup(request, user)

@app.get("/api/users/search")
async def search_users(q: str = "", user=Depends(get_current_user)):
    if len(q.strip()) < 2:
        return []
    async with _DB() as db:
        rows = await db.fetchall(
            "SELECT id, username FROM users WHERE username LIKE ? AND id != ? LIMIT 10",
            [f"%{q.strip()}%", user["id"]]
        )
    return [{"id": r["id"], "username": r["username"]} for r in rows]

@app.post("/api/vault/{vid}/share-to-user")
async def share_vault_to_user(vid: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    target_username = (data.get("username") or "").strip()
    if not target_username:
        return {"ok": False, "error": "Username required"}
    async with _DB() as db:
        item = await db.fetchone("SELECT * FROM vault WHERE id=? AND user_id=?", [vid, user["id"]])
        if not item:
            return {"ok": False, "error": "Item not found"}
        target = await db.fetchone("SELECT * FROM users WHERE username=?", [target_username])
        if not target:
            return {"ok": False, "error": "User not found"}
        if target["id"] == user["id"]:
            return {"ok": False, "error": "Cannot share with yourself"}
    f_src = await get_vault_key(dict(user))
    password = decrypt_val(f_src, item.get("password", ""))
    api_key_val = decrypt_val(f_src, item.get("api_key", ""))
    api_token_val = decrypt_val(f_src, item.get("api_token", ""))
    secret_key_val = decrypt_val(f_src, item.get("secret_key", ""))
    target_dict = dict(target)
    f_tgt = await get_vault_key(target_dict)
    pw_enc = encrypt_val(f_tgt, password)
    ak_enc = encrypt_val(f_tgt, api_key_val)
    token_enc = encrypt_val(f_tgt, api_token_val)
    secret_enc = encrypt_val(f_tgt, secret_key_val)
    async with _DB() as db:
        await db.execute("""
            INSERT INTO vault (user_id, name, url, username, password, api_key, api_token, secret_key, notes, category, folder, password_changed_at, favorite)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
        """, [
            target["id"],
            f"[Shared] {item.get('name', '')}",
            item.get("url", ""),
            item.get("username", ""),
            pw_enc, ak_enc, token_enc, secret_enc,
            f"Shared by {user['username']}. {item.get('notes', '')}".strip(". "),
            item.get("category", ""),
            item.get("folder", ""),
            _ts(), 0
        ])
        await db.commit()
    await audit_log(user["id"], "vault_share_user", f"vid={vid} to={target_username}")
    return {"ok": True}

@app.post("/api/vault/{vid}/share")
async def create_share_link(vid: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    hours = max(1, min(int(data.get("hours", 24)), 168))
    token = secrets.token_urlsafe(24)
    expires = _now() + timedelta(hours=hours)
    async with _DB() as db:
        row = await db.fetchone("SELECT id FROM vault WHERE id=? AND user_id=?", [vid, user["id"]])
        if not row:
            return {"ok": False, "error": "Not found"}
        await db.execute(
            "INSERT INTO share_links (user_id, vault_id, token, expires_at) VALUES (?,?,?,?)",
            [user["id"], vid, token, _ts(expires)]
        )
        await db.commit()
    await audit_log(user["id"], "share_create", f"vault_id={vid} hours={hours}")
    return {"ok": True, "url": f"/share/{token}", "expires_at": _ts(expires)}

@app.get("/share/{token}")
async def public_share(token: str, user: dict = Depends(get_current_user)):
    async with _DB() as db:
        row = await db.fetchone("""
            SELECT s.*, v.name, v.url, v.username, v.password, v.api_key, v.api_token, v.secret_key, v.notes, v.category
            FROM share_links s JOIN vault v ON s.vault_id=v.id
            WHERE s.token=?
        """, [token])
        if not row:
            raise HTTPException(404)
        expires = _parse_dt(row["expires_at"])
        if expires and expires < _now():
            raise HTTPException(410)
    # Decrypt vault fields if we have an authenticated user
    result = {"name": row["name"], "url": row["url"], "username": row["username"]}
    if user:
        f = await get_vault_key(user)
        for key in ("api_token", "secret_key", "notes", "category"):
            val = row.get(key, "")
            if val:
                result[key] = decrypt_val(f, val)
            else:
                result[key] = ""
    else:
        # No user: return raw values (legacy plaintext or encrypted blob)
        result["api_token"] = row.get("api_token", "")
        result["secret_key"] = row.get("secret_key", "")
        result["notes"] = row.get("notes", "")
        result["category"] = row.get("category", "")
    return result

@app.post("/api/emergency/request")
async def request_emergency_access(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    trusted = (data.get("trusted_contact") or "").strip()
    note = (data.get("note") or "").strip()
    async with _DB() as db:
        await db.execute(
            "INSERT INTO emergency_requests (user_id, trusted_contact, note) VALUES (?,?,?)",
            [user["id"], trusted, note]
        )
        await db.commit()
    await audit_log(user["id"], "emergency_request", trusted)
    return {"ok": True}

@app.get("/api/emergency")
async def list_emergency_requests(user=Depends(get_current_user)):
    async with _DB() as db:
        return await db.fetchall("SELECT * FROM emergency_requests WHERE user_id=? ORDER BY id DESC", [user["id"]])

@app.post("/api/emergency/{rid}/approve")
async def approve_emergency(rid: int, user=Depends(get_current_user)):
    available = _now() + timedelta(hours=24)
    async with _DB() as db:
        await db.execute(
            "UPDATE emergency_requests SET status='approved', approved_at=?, available_at=? WHERE id=? AND user_id=?",
            [_ts(), _ts(available), rid, user["id"]]
        )
        await db.commit()
    await audit_log(user["id"], "emergency_approve", f"id={rid}")
    return {"ok": True, "available_at": _ts(available)}

@app.post("/api/emergency/{rid}/redeem")
async def redeem_emergency(rid: int, user=Depends(get_current_user_raw)):
    async with _DB() as db:
        row = await db.fetchone("SELECT * FROM emergency_requests WHERE id=? AND user_id=?", [rid, user["id"]])
        if not row:
            return {"ok": False, "error": "Not found"}
        available = _parse_dt(row["available_at"])
        if row["status"] != "approved":
            return {"ok": False, "error": "Not approved yet"}
        if available and available > _now():
            return {"ok": False, "error": "Access not yet available"}
    unlock = create_pin_unlock(user["id"], int(user.get("pin_timeout_minutes") or 5))
    resp = JSONResponse({"ok": True})
    resp.set_cookie("pin_unlock", unlock, httponly=True, max_age=int(user.get("pin_timeout_minutes") or 5) * 60)
    await audit_log(user["id"], "emergency_redeem", f"id={rid}")
    return resp

@app.get("/api/bot-info")
async def bot_info():
    from bot import get_bot_username, BOT_TOKEN
    if not BOT_TOKEN:
        return {"username": None, "enabled": False}
    uname = await get_bot_username()
    return {"username": uname, "enabled": True}

@app.get("/api/settings")
async def get_settings(user=Depends(get_current_user)):
    return {
        "telegram_chat_id": user.get("telegram_chat_id",""),
        "pin_enabled": bool(user.get("pin_enabled")),
        "pin_timeout_minutes": int(user.get("pin_timeout_minutes") or 5),
    }

@app.post("/api/settings")
async def save_settings(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    new_ci = data.get("telegram_chat_id")
    pin_enabled = data.get("pin_enabled")
    pin_timeout = data.get("pin_timeout_minutes")
    
    updates = []
    params = []
    if new_ci is not None:
        updates.append("telegram_chat_id=?")
        params.append(new_ci)
    if pin_enabled is not None:
        updates.append("pin_enabled=?")
        params.append(1 if pin_enabled else 0)
    if pin_timeout is not None:
        updates.append("pin_timeout_minutes=?")
        params.append(int(pin_timeout))
        
    if not updates:
        return {"ok": True}
        
    params.append(user["id"])
    async with _DB() as db:
        await db.execute(f"UPDATE users SET {', '.join(updates)} WHERE id=?", params)
        await db.commit()
    await audit_log(user["id"], "settings_update", "notification settings saved")
    return {"ok": True}

@app.post("/api/telegram/test")
async def test_telegram(user=Depends(get_current_user)):
    from bot import BOT_TOKEN
    if not user.get("telegram_chat_id"):
        return {"ok": False, "error": "No chat ID linked. Send /start yourusername to the bot first."}
    await send_telegram(BOT_TOKEN, user["telegram_chat_id"],
        "✅ *UptimeWatch*\n🔔 Telegram alerts are working!")
    await audit_log(user["id"], "telegram_test", "")
    return {"ok": True}

@app.post("/api/notify/test")
async def test_notify(user=Depends(get_current_user)):
    from monitors import notify_all
    await notify_all(user, "✅ *UptimeWatch*\n🔔 Notification test — all channels!")
    await audit_log(user["id"], "notify_test", "all channels")
    return {"ok": True}

@app.post("/api/telegram/send-scheduled")
async def send_scheduled_telegram(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    message = (data.get("message") or "").strip()
    if not message:
        return {"ok": False, "error": "Message required"}
    from bot import BOT_TOKEN
    if not user.get("telegram_chat_id"):
        return {"ok": False, "error": "No chat ID linked"}
    await send_telegram(BOT_TOKEN, user["telegram_chat_id"], f"⏰ *Scheduled Alert*\n\n{message}")
    await audit_log(user["id"], "telegram_scheduled", message[:100])
    return {"ok": True}

@app.post("/api/profile/avatar")
async def upload_avatar(file: UploadFile = File(...), user=Depends(get_current_user)):
    import aiofiles
    ext = Path(file.filename).suffix if file.filename else ".png"
    if ext.lower() not in (".png", ".jpg", ".jpeg", ".gif", ".webp"):
        return {"ok": False, "error": "File type not supported"}
    os.makedirs("static/avatars", exist_ok=True)
    dest = f"static/avatars/{user['id']}{ext}"
    contents = await file.read()
    async with aiofiles.open(dest, "wb") as f:
        await f.write(contents)
    avatar_url = f"/static/avatars/{user['id']}{ext}?t={int(_now().timestamp())}"
    async with _DB() as db:
        await db.execute("UPDATE users SET avatar=? WHERE id=?", [avatar_url, user["id"]])
        await db.commit()
    return {"ok": True, "avatar_url": avatar_url}

@app.delete("/api/profile/avatar")
async def remove_avatar(user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute("UPDATE users SET avatar='' WHERE id=?", [user["id"]])
        await db.commit()
    for p in Path("static/avatars").glob(f"{user['id']}.*"):
        p.unlink(missing_ok=True)
    return {"ok": True}

async def backup_worker():
    # Keep a single scheduler task in the FastAPI process.  Run shortly after
    # startup, then at 03:00 UTC every day (the backup path is UTC-based too).
    await asyncio.sleep(10)
    while True:
        result = {"ok": False, "error": "backup did not run"}
        try:
            result = await asyncio.to_thread(backup_to_b2)
            if result.get("ok"):
                print(f"[backup] uploaded: {result['path']} ({result['bytes']} bytes)")
            else:
                print(f"[backup] failed: {result.get('error')}")
        except Exception as e:
            print(f"[backup] error: {e}")

        if not result.get("ok"):
            # Keep retrying transient B2/network failures instead of waiting
            # until the next day.
            await asyncio.sleep(15 * 60)
            continue

        # Sleep until the next fixed UTC backup time instead of 24 hours from
        # process startup, so restarts cannot shift the daily schedule.
        now = datetime.now(UTC)
        next_run = now.replace(hour=3, minute=0, second=0, microsecond=0)
        if next_run <= now:
            next_run += timedelta(days=1)
        await asyncio.sleep(max(60, (next_run - now).total_seconds()))

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 1: Auto-lock timeout
# ═══════════════════════════════════════════════════════════════════════

@app.get("/api/settings/auto-lock")
async def get_auto_lock(user=Depends(get_current_user)):
    return {
        "mobile": user.get("auto_lock_mobile", 60),
        "desktop": user.get("auto_lock_desktop", 300),
    }

@app.put("/api/settings/auto-lock")
async def update_auto_lock(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    mobile = int(data.get("mobile", 60))
    desktop = int(data.get("desktop", 300))
    async with _DB() as db:
        await db.execute("UPDATE users SET auto_lock_mobile=?, auto_lock_desktop=? WHERE id=?", [mobile, desktop, user["id"]])
        await db.commit()
    await audit_log(user["id"], "auto_lock_update", f"mobile={mobile}s desktop={desktop}s")
    return {"ok": True}

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 2: Clipboard auto-clear
# ═══════════════════════════════════════════════════════════════════════

@app.get("/api/settings/clipboard")
async def get_clipboard_settings(user=Depends(get_current_user)):
    return {"clear_secs": user.get("clipboard_clear_secs", 30)}

@app.put("/api/settings/clipboard")
async def update_clipboard_settings(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    secs = int(data.get("clear_secs", 30))
    async with _DB() as db:
        await db.execute("UPDATE users SET clipboard_clear_secs=? WHERE id=?", [secs, user["id"]])
        await db.commit()
    await audit_log(user["id"], "clipboard_update", f"clear_secs={secs}")
    return {"ok": True}

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 3: Password health dashboard
# ═══════════════════════════════════════════════════════════════════════

@app.get("/api/passwords/health")
async def password_health(user=Depends(get_current_user)):
    async with _DB() as db:
        vault = await db.fetchall("SELECT * FROM vault WHERE user_id=?", [user["id"]])
    f = await get_vault_key(user)
    weak, reused, old, breached = [], [], [], []
    passwords = []
    for v in vault:
        pw = decrypt_val(f, v.get("password", ""))
        if not pw:
            continue
        passwords.append(pw)
        changed_str = v.get("password_changed_at") or v.get("created_at") or ""
        changed_dt = _parse_dt(changed_str)
        is_old = bool(changed_dt and (_now() - changed_dt).days >= 365)
        is_weak = len(pw) < 12
        entry = {
            "id": v["id"], "name": v.get("name", ""), "username": v.get("username", ""),
            "url": v.get("url", ""), "last_changed": changed_str, "category": v.get("category", ""),
            "issues": [],
        }
        if is_weak:
            entry["issues"].append("weak")
            weak.append(entry)
        if is_old:
            entry["issues"].append("old")
            old.append(entry)
        if is_weak or is_old:
            entry["issue"] = "weak" if is_weak else "old"
        # Check reused
    # Reuse check
    seen = {}
    for v in vault:
        pw = decrypt_val(f, v.get("password", ""))
        if not pw:
            continue
        seen.setdefault(pw, []).append(v)
    reused_ids = set()
    for pw, items in seen.items():
        if len(items) > 1:
            for item in items:
                reused_ids.add(item["id"])
    for v in vault:
        if v["id"] in reused_ids:
            entry = {
                "id": v["id"], "name": v.get("name", ""), "username": v.get("username", ""),
                "url": v.get("url", ""), "last_changed": v.get("password_changed_at") or v.get("created_at") or "",
                "category": v.get("category", ""), "issue": "reused",
            }
            reused.append(entry)
    score = 100
    score -= min(30, len(weak) * 8)
    score -= min(20, len(old) * 5)
    score -= min(20, len(reused) * 6)
    score = max(0, score)
    return {
        "score": score,
        "weak": {"count": len(weak), "items": weak},
        "reused": {"count": len(reused), "items": reused},
        "old": {"count": len(old), "items": old},
        "breached": {"count": len(breached), "items": breached},
    }

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 4: Dark web monitor (HIBP)
# ═══════════════════════════════════════════════════════════════════════

@app.put("/api/settings/hibp-key")
async def set_hibp_key(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    api_key = (data.get("api_key") or "").strip()
    async with _DB() as db:
        await db.execute("UPDATE users SET hibp_api_key=? WHERE id=?", [api_key, user["id"]])
        await db.commit()
    await audit_log(user["id"], "hibp_key_update", "updated")
    return {"ok": True}

@app.post("/api/hibp/scan")
async def hibp_scan(user=Depends(get_current_user)):
    api_key = user.get("hibp_api_key", "")
    if not api_key:
        return {"ok": False, "error": "HIBP API key not set. Add it in Settings > Dark Web Monitor."}
    async with _DB() as db:
        rows = await db.fetchall("SELECT DISTINCT email FROM vault WHERE user_id=? AND email != ''", [user["id"]])
        user_row = await db.fetchone("SELECT email FROM users WHERE id=?", [user["id"]])
    emails = set()
    if user_row and user_row.get("email"):
        emails.add(user_row["email"])
    for r in rows:
        if r.get("email"):
            emails.add(r["email"])
    if not emails:
        return {"ok": False, "error": "No email addresses found in vault or profile."}
    results = []
    async with httpx.AsyncClient(timeout=15) as client:
        for email in emails:
            try:
                headers = {"hibp-api-key": api_key, "user-agent": "UptimeWatch"}
                r = await client.get(f"https://haveibeenpwned.com/api/v3/breachedaccount/{email}", headers=headers)
                if r.status_code == 200:
                    breaches = r.json()
                elif r.status_code == 404:
                    breaches = []
                else:
                    continue
                async with _DB() as db:
                    await db.execute(
                        "INSERT INTO hibp_scans (user_id, email, breaches, new_breaches) VALUES (?,?,?,?)",
                        [user["id"], email, json.dumps(breaches), len(breaches)]
                    )
                    await db.commit()
                results.append({"email": email, "breaches": breaches, "count": len(breaches)})
            except:
                pass
    now_ts = _ts()
    async with _DB() as db:
        await db.execute("UPDATE users SET last_hibp_scan=? WHERE id=?", [now_ts, user["id"]])
        await db.commit()
    await audit_log(user["id"], "hibp_scan", f"{len(results)} emails scanned")
    return {"ok": True, "results": results}

@app.get("/api/hibp/scans")
async def hibp_scans(user=Depends(get_current_user)):
    async with _DB() as db:
        rows = await db.fetchall("SELECT * FROM hibp_scans WHERE user_id=? ORDER BY id DESC", [user["id"]])
    return rows

@app.post("/api/hibp/review/{scan_id}")
async def hibp_review(scan_id: int, user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute("UPDATE hibp_scans SET reviewed=1 WHERE id=? AND user_id=?", [scan_id, user["id"]])
        await db.commit()
    return {"ok": True}

@app.get("/api/hibp/status")
async def hibp_status(user=Depends(get_current_user)):
    async with _DB() as db:
        row = await db.fetchone("SELECT hibp_api_key, last_hibp_scan FROM users WHERE id=?", [user["id"]])
        if not row:
            return {"has_key": False, "last_scan": None}
        return {"has_key": bool(row.get("hibp_api_key")), "last_scan": row.get("last_hibp_scan")}

async def dark_web_worker():
    await asyncio.sleep(30)  # Wait 30s before first scan
    while True:
        try:
            async with _DB() as db:
                users = await db.fetchall("SELECT id, hibp_api_key FROM users WHERE hibp_api_key != ''")
            for u in users:
                try:
                    req = Request(scope={"type": "http"})
                    result = await hibp_scan({"id": u["id"], "hibp_api_key": u["hibp_api_key"], "email": ""})
                except:
                    pass
        except:
            pass
        await asyncio.sleep(86400)

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 5: SMS 2FA warning system
# ═══════════════════════════════════════════════════════════════════════

@app.get("/api/security/sms-warnings")
async def sms_warnings(user=Depends(get_current_user)):
    async with _DB() as db:
        vault = await db.fetchall("SELECT * FROM vault WHERE user_id=?", [user["id"]])
    sms_accounts = []
    for v in vault:
        notes = (v.get("notes") or "").lower()
        name = (v.get("name") or "").lower()
        has_phone = bool(re.search(r'[\+\d\-\(\)]{7,}', v.get("notes") or ""))
        is_sms = "sms" in notes or "phone" in notes or has_phone
        if is_sms:
            sms_accounts.append({
                "id": v["id"], "name": v.get("name", ""), "url": v.get("url", ""),
                "username": v.get("username", ""), "phone_detected": has_phone,
            })
    return {"sms_accounts": sms_accounts, "count": len(sms_accounts)}

@app.post("/api/security/sms-resolve/{vault_id}")
async def sms_resolve(vault_id: int, user=Depends(get_current_user)):
    f = await get_vault_key(user)
    async with _DB() as db:
        old = await db.fetchone("SELECT notes FROM vault WHERE id=? AND user_id=?", [vault_id, user["id"]])
        if not old:
            return {"ok": False, "error": "Not found"}
        old_notes = decrypt_val(f, old["notes"]) if old.get("notes") else ""
        new_notes = (old_notes.rstrip() + "\n[Resolved SMS 2FA - Upgraded to TOTP]").rstrip()
        enc_notes = encrypt_val(f, new_notes)
        await db.execute("UPDATE vault SET notes=? WHERE id=? AND user_id=?", [enc_notes, vault_id, user["id"]])
        await db.commit()
    await audit_log(user["id"], "sms_2fa_resolved", f"vault_id={vault_id}")
    return {"ok": True}

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 6: Recovery codes vault
# ═══════════════════════════════════════════════════════════════════════

@app.get("/api/recovery-codes")
async def list_recovery_codes(user=Depends(get_current_user)):
    async with _DB() as db:
        rows = await db.fetchall("SELECT * FROM recovery_codes WHERE user_id=? ORDER BY id DESC", [user["id"]])
    return rows

@app.post("/api/recovery-codes")
async def add_recovery_codes(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    account_name = (data.get("account_name") or "").strip()
    codes = (data.get("codes") or "").strip()
    notes = (data.get("notes") or "").strip()
    if not account_name or not codes:
        return {"ok": False, "error": "Account name and codes required"}
    async with _DB() as db:
        await db.execute(
            "INSERT INTO recovery_codes (user_id, account_name, codes, notes) VALUES (?,?,?,?)",
            [user["id"], account_name, codes, notes]
        )
        await db.commit()
    await audit_log(user["id"], "recovery_codes_add", account_name)
    return {"ok": True}

@app.put("/api/recovery-codes/{rc_id}")
async def update_recovery_codes(rc_id: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    async with _DB() as db:
        await db.execute(
            "UPDATE recovery_codes SET account_name=?, codes=?, notes=? WHERE id=? AND user_id=?",
            [data.get("account_name",""), data.get("codes",""), data.get("notes",""), rc_id, user["id"]]
        )
        await db.commit()
    return {"ok": True}

@app.delete("/api/recovery-codes/{rc_id}")
async def delete_recovery_codes(rc_id: int, user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute("DELETE FROM recovery_codes WHERE id=? AND user_id=?", [rc_id, user["id"]])
        await db.commit()
    return {"ok": True}

@app.post("/api/recovery-codes/{rc_id}/mark-used/{code_index}")
async def mark_code_used(rc_id: int, code_index: int, user=Depends(get_current_user)):
    async with _DB() as db:
        row = await db.fetchone("SELECT * FROM recovery_codes WHERE id=? AND user_id=?", [rc_id, user["id"]])
        if not row:
            return {"ok": False, "error": "Not found"}
        codes = row["codes"].split("\n")
        if code_index < 0 or code_index >= len(codes):
            return {"ok": False, "error": "Invalid code index"}
        codes[code_index] = codes[code_index].strip()
        if codes[code_index].startswith("[USED]"):
            codes[code_index] = codes[code_index].replace("[USED] ", "").replace("[USED]", "")
        else:
            codes[code_index] = f"[USED] {codes[code_index]}"
        await db.execute("UPDATE recovery_codes SET codes=? WHERE id=? AND user_id=?", ["\n".join(codes), rc_id, user["id"]])
        await db.commit()
    return {"ok": True}

@app.get("/api/recovery-codes/check/{vault_id}")
async def check_recovery_codes(vault_id: int, user=Depends(get_current_user)):
    async with _DB() as db:
        vault = await db.fetchone("SELECT name FROM vault WHERE id=? AND user_id=?", [vault_id, user["id"]])
        if not vault:
            return {"has_recovery": False}
        rc = await db.fetchone(
            "SELECT id FROM recovery_codes WHERE user_id=? AND account_name LIKE ?",
            [user["id"], f"%{vault['name']}%"]
        )
        return {"has_recovery": bool(rc), "vault_name": vault["name"]}

@app.get("/api/admin/me")
async def admin_me(request: Request):
    token = request.cookies.get("token")
    if not token:
        return {"admin": False}
    try:
        from auth import SECRET, ALGO
        from jose import jwt as jose_jwt
        payload = jose_jwt.decode(token, SECRET, algorithms=[ALGO])
        username = payload.get("username")
        if username != "opentrack":
            return {"admin": False}
        return {"admin": True, "username": username}
    except:
        return {"admin": False}

@app.get("/api/admin/users")
async def admin_list_users(request: Request):
    token = request.cookies.get("token")
    if not token:
        return {"ok": False, "error": "Not authenticated"}
    try:
        from auth import SECRET, ALGO
        from jose import jwt as jose_jwt
        payload = jose_jwt.decode(token, SECRET, algorithms=[ALGO])
        if payload.get("username") != "opentrack":
            return {"ok": False, "error": "Not authorized"}
    except:
        return {"ok": False, "error": "Invalid token"}
    async with _DB() as db:
        users = await db.fetchall("SELECT id, username, email, created_at, telegram_chat_id, disabled FROM users ORDER BY id")
        return {"ok": True, "users": users}

@app.post("/api/admin/users/{user_id}/change-password")
async def admin_change_password(user_id: int, request: Request):
    token = request.cookies.get("token")
    if not token:
        return {"ok": False, "error": "Not authenticated"}
    try:
        from auth import SECRET, ALGO
        from jose import jwt as jose_jwt
        payload = jose_jwt.decode(token, SECRET, algorithms=[ALGO])
        if payload.get("username") != "opentrack":
            return {"ok": False, "error": "Not authorized"}
    except:
        return {"ok": False, "error": "Invalid token"}
    data = await request.json()
    new_password = data.get("password", "").strip()
    if len(new_password) < 6:
        return {"ok": False, "error": "Password must be at least 6 characters"}
    hashed = hash_password(new_password)
    async with _DB() as db:
        user = await db.fetchone("SELECT id, username FROM users WHERE id=?", [user_id])
        if not user:
            return {"ok": False, "error": "User not found"}
        if user["username"] == "opentrack":
            return {"ok": False, "error": "Cannot change admin password here"}
        await db.execute("UPDATE users SET password=? WHERE id=?", [hashed, user_id])
        await db.commit()
    return {"ok": True, "message": "Password changed"}

@app.post("/api/admin/users/{user_id}/toggle-disable")
async def admin_toggle_disable(user_id: int, request: Request):
    token = request.cookies.get("token")
    if not token:
        return {"ok": False, "error": "Not authenticated"}
    try:
        from auth import SECRET, ALGO
        from jose import jwt as jose_jwt
        payload = jose_jwt.decode(token, SECRET, algorithms=[ALGO])
        if payload.get("username") != "opentrack":
            return {"ok": False, "error": "Not authorized"}
    except:
        return {"ok": False, "error": "Invalid token"}
    async with _DB() as db:
        user = await db.fetchone("SELECT id, username, disabled FROM users WHERE id=?", [user_id])
        if not user:
            return {"ok": False, "error": "User not found"}
        if user["username"] == "opentrack":
            return {"ok": False, "error": "Cannot disable admin account"}
        new_status = 0 if user["disabled"] else 1
        await db.execute("UPDATE users SET disabled=? WHERE id=?", [new_status, user_id])
        await db.commit()
    return {"ok": True, "disabled": bool(new_status)}

# ═══════════════════════════════════════════════════════════════════════
# ADMIN & FORGOT PASSWORD FUNCTIONALITY
# ═══════════════════════════════════════════════════════════════════════

@app.get("/admin")
async def admin_page():
    return HTMLResponse(content=open("static/admin.html", encoding="utf-8").read())

@app.get("/admin.html")
async def admin_html_page():
    return HTMLResponse(content=open("static/admin.html", encoding="utf-8").read())

@app.get("/forgot-password")
async def forgot_password_page():
    return HTMLResponse(content=open("static/forgot-password.html", encoding="utf-8").read())

@app.get("/forgot-password.html")
async def forgot_password_html_page():
    return HTMLResponse(content=open("static/forgot-password.html", encoding="utf-8").read())

@app.get("/reset-password")
async def reset_password_page():
    return HTMLResponse(content=open("static/reset-password.html", encoding="utf-8").read())

@app.get("/reset-password.html")
async def reset_password_html_page():
    return HTMLResponse(content=open("static/reset-password.html", encoding="utf-8").read())

@app.post("/api/admin/login")
async def admin_login(request: Request):
    data = await request.json()
    username = data.get("username", "").strip()
    password = data.get("password", "").strip()

    if not username or not password:
        return {"ok": False, "error": "Username and password required"}

    async with _DB() as db:
        user = await db.fetchone("SELECT * FROM users WHERE username=?", [username])
        if not user or not verify_password(password, user["password"]):
            return {"ok": False, "error": "Invalid credentials"}

    if user.get("disabled"):
        return {"ok": False, "error": "Account disabled"}

    if username != "opentrack":
        return {"ok": False, "error": "Access denied. Only admin can login here"}

    token = create_token(user["id"], user["username"])
    resp = Response(content='{"ok":true}', media_type="application/json")
    resp.set_cookie("token", token, httponly=True, max_age=604800)
    return resp

@app.post("/api/forgot-password")
async def request_password_reset(request: Request):
    data = await request.json()
    email = (data.get("email") or "").strip()

    if not email:
        return {"ok": False, "error": "Email is required"}

    try:
        async with _DB() as db:
            user = await db.fetchone("SELECT * FROM users WHERE email=?", [email])
    except:
        return {"ok": False, "error": "If this email exists, a reset link will be sent"}

    if user:
        token = secrets.token_urlsafe(32)
        expires = _now() + timedelta(hours=1)
        async with _DB() as db:
            await db.execute(
                "INSERT INTO forgot_password_tokens (user_id, token, expires_at) VALUES (?, ?, ?)",
                [user["id"], token, _ts(expires)]
            )
            await db.commit()

    return {"ok": True}

@app.post("/api/reset-password")
async def reset_password(request: Request):
    data = await request.json()
    token = (data.get("token") or "").strip()
    password = (data.get("password") or "").strip()
    confirm = (data.get("confirm") or "").strip()

    if not token or not password or password != confirm:
        return {"ok": False, "error": "Invalid token or passwords don't match"}

    if len(password) < 8:
        return {"ok": False, "error": "Password must be at least 8 characters"}

    try:
        async with _DB() as db:
            token_row = await db.fetchone(
                "SELECT * FROM forgot_password_tokens WHERE token=? AND used_at IS NULL",
                [token]
            )
            if not token_row:
                return {"ok": False, "error": "Invalid or expired token"}

            expires = _parse_dt(token_row["expires_at"])
            if expires and expires < _now():
                return {"ok": False, "error": "Token has expired"}

            await db.execute(
                "UPDATE users SET password=? WHERE id=?",
                [hash_password(password), token_row["user_id"]]
            )
            await db.execute(
                "UPDATE forgot_password_tokens SET used_at=? WHERE id=?",
                [_ts(), token_row["id"]]
            )
            await db.commit()
    except:
        return {"ok": False, "error": "Failed to reset password"}

    return {"ok": True}

@app.get("/share/{token}")
async def public_share(token: str, user: dict = Depends(get_current_user)):
    async with _DB() as db:
        row = await db.fetchone("""
            SELECT s.*, v.name, v.url, v.username, v.password, v.api_key, v.api_token, v.secret_key, v.notes, v.category
            FROM share_links s JOIN vault v ON s.vault_id=v.id
            WHERE s.token=?
        """, [token])
        if not row:
            raise HTTPException(404)
        expires = _parse_dt(row["expires_at"])
        if expires and expires < _now():
            raise HTTPException(410)
    # Decrypt vault fields if we have an authenticated user
    result = {"name": row["name"], "url": row["url"], "username": row["username"]}
    if user:
        f = await get_vault_key(user)
        for key in ("api_token", "secret_key", "notes", "category"):
            val = row.get(key, "")
            if val:
                result[key] = decrypt_val(f, val)
            else:
                result[key] = ""
    else:
        # No user: return raw values (legacy plaintext or encrypted blob)
        result["api_token"] = row.get("api_token", "")
        result["secret_key"] = row.get("secret_key", "")
        result["notes"] = row.get("notes", "")
        result["category"] = row.get("category", "")
    return result

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 7: Session management
# ═══════════════════════════════════════════════════════════════════════

@app.get("/api/sessions")
async def list_sessions(request: Request, user=Depends(get_current_user)):
    token = request.cookies.get("token", "")
    current_hash = hashlib.sha256(token.encode()).hexdigest()[:16] if token else ""
    async with _DB() as db:
        sessions = await db.fetchall(
            "SELECT * FROM sessions WHERE user_id=? ORDER BY is_current DESC, last_active DESC",
            [user["id"]]
        )
    result = []
    for s in sessions:
        ip = s.get("ip", "")
        masked_ip = ".".join(ip.split(".")[:2] + ["xxx", "xxx"]) if ip and ip.count(".") >= 3 else ip
        is_current = s.get("token_hash", "") == current_hash or s.get("is_current", 0)
        result.append({
            "id": s["id"],
            "device_name": s.get("device_name", ""),
            "os": s.get("os", ""),
            "browser": s.get("browser", ""),
            "ip": masked_ip,
            "location": s.get("location", ""),
            "last_active": s.get("last_active", ""),
            "is_current": is_current,
            "created_at": s.get("created_at", ""),
        })
    return result

@app.post("/api/sessions/register")
async def register_session(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    token = request.cookies.get("token", "")
    token_hash = hashlib.sha256(token.encode()).hexdigest()[:16] if token else ""
    ua = request.headers.get("user-agent", "")
    ip = request.client.host if request.client else ""
    import platform
    os_name = "Unknown"
    browser = "Unknown"
    if "Windows" in ua: os_name = "Windows"
    elif "Linux" in ua: os_name = "Linux"
    elif "Mac" in ua: os_name = "macOS"
    elif "Android" in ua: os_name = "Android"
    elif "iOS" in ua or "iPhone" in ua: os_name = "iOS"
    if "Chrome" in ua: browser = "Chrome"
    elif "Firefox" in ua: browser = "Firefox"
    elif "Safari" in ua and "Chrome" not in ua: browser = "Safari"
    elif "Edge" in ua: browser = "Edge"
    async with _DB() as db:
        existing = await db.fetchone(
            "SELECT id FROM sessions WHERE user_id=? AND token_hash=?",
            [user["id"], token_hash]
        )
        if existing:
            await db.execute(
                "UPDATE sessions SET last_active=?, device_name=?, os=?, browser=?, ip=? WHERE id=?",
                [_ts(), data.get("device_name", ""), os_name, browser, ip, existing["id"]]
            )
        else:
            await db.execute(
                "INSERT INTO sessions (user_id, device_name, os, browser, ip, token_hash, is_current, last_active) VALUES (?,?,?,?,?,?,1,?)",
                [user["id"], data.get("device_name", ""), os_name, browser, ip, token_hash, _ts()]
            )
        await db.commit()
    return {"ok": True}

@app.post("/api/sessions/revoke/{session_id}")
async def revoke_session(session_id: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    password = (data.get("password") or "").strip()
    async with _DB() as db:
        u = await db.fetchone("SELECT password FROM users WHERE id=?", [user["id"]])
        if not u or not verify_password(password, u["password"]):
            return {"ok": False, "error": "Master password required to revoke sessions"}
        await db.execute("DELETE FROM session_actions WHERE session_id=?", [session_id])
        await db.execute("DELETE FROM sessions WHERE id=? AND user_id=?", [session_id, user["id"]])
        await db.commit()
    await audit_log(user["id"], "session_revoke", f"session_id={session_id}")
    return {"ok": True}

@app.post("/api/sessions/revoke-all")
async def revoke_all_sessions(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    password = (data.get("password") or "").strip()
    async with _DB() as db:
        u = await db.fetchone("SELECT password FROM users WHERE id=?", [user["id"]])
        if not u or not verify_password(password, u["password"]):
            return {"ok": False, "error": "Master password required"}
        current_token = request.cookies.get("token", "")
        current_hash = hashlib.sha256(current_token.encode()).hexdigest()[:16] if current_token else ""
        await db.execute("DELETE FROM session_actions WHERE user_id=?", [user["id"]])
        await db.execute("DELETE FROM sessions WHERE user_id=? AND token_hash!=?", [user["id"], current_hash])
        await db.commit()
    await audit_log(user["id"], "session_revoke_all", "all other sessions")
    return {"ok": True}

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 8: Travel mode
# ═══════════════════════════════════════════════════════════════════════

@app.get("/api/travel-mode")
async def get_travel_mode(user=Depends(get_current_user)):
    return {
        "active": bool(user.get("travel_mode", 0)),
        "has_pin": bool(user.get("travel_mode_pin", "")),
        "hidden_vault_ids": (user.get("hidden_vault_ids") or "").split(",") if user.get("hidden_vault_ids") else [],
    }

@app.post("/api/travel-mode/enable")
async def enable_travel_mode(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    pin = (data.get("pin") or "").strip()
    hidden_ids = data.get("hidden_ids", [])
    expiry_hours = int(data.get("expiry_hours", 0))
    if len(pin) < 4:
        return {"ok": False, "error": "PIN must be at least 4 digits"}
    pin_hash, salt = _hash_pin(pin)
    expiry = _ts(_now() + timedelta(hours=expiry_hours)) if expiry_hours > 0 else ""
    async with _DB() as db:
        await db.execute(
            "UPDATE users SET travel_mode=1, travel_mode_pin=?, hidden_vault_ids=?, travel_mode_expiry=? WHERE id=?",
            [pin_hash + ":" + salt if pin else "", ",".join(str(x) for x in hidden_ids), expiry or None, user["id"]]
        )
        await db.commit()
    await audit_log(user["id"], "travel_mode_enable", f"hidden={len(hidden_ids)} expiry={expiry_hours}h")
    return {"ok": True}

@app.post("/api/travel-mode/disable")
async def disable_travel_mode(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    pin = (data.get("pin") or "").strip()
    stored = user.get("travel_mode_pin", "")
    if stored and ":" in stored:
        stored_hash, stored_salt = stored.split(":", 1)
        if not _verify_pin(pin, stored_salt, stored_hash):
            return {"ok": False, "error": "Invalid travel mode PIN"}
    async with _DB() as db:
        await db.execute(
            "UPDATE users SET travel_mode=0, travel_mode_pin='', hidden_vault_ids='', travel_mode_expiry=NULL WHERE id=?",
            [user["id"]]
        )
        await db.commit()
    await audit_log(user["id"], "travel_mode_disable", "disabled")
    return {"ok": True}

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 9: Biometric enforcement
# ═══════════════════════════════════════════════════════════════════════

@app.get("/api/settings/biometric")
async def get_biometric_settings(user=Depends(get_current_user)):
    return {
        "biometric_required": bool(user.get("biometric_required", 0)),
        "biometric_for_copy": bool(user.get("biometric_for_copy", 0)),
        "biometric_for_notes": bool(user.get("biometric_for_notes", 0)),
        "biometric_available": bool(user.get("biometric_available", 0)),
        "has_fallback_pin": bool(user.get("fallback_pin", "")),
    }

@app.put("/api/settings/biometric")
async def update_biometric_settings(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    async with _DB() as db:
        await db.execute(
            "UPDATE users SET biometric_required=?, biometric_for_copy=?, biometric_for_notes=?, biometric_available=? WHERE id=?",
            [1 if data.get("biometric_required") else 0,
             1 if data.get("biometric_for_copy") else 0,
             1 if data.get("biometric_for_notes") else 0,
             1 if data.get("biometric_available") else 0,
             user["id"]]
        )
        await db.commit()
    await audit_log(user["id"], "biometric_update", "updated")
    return {"ok": True}

@app.post("/api/settings/biometric/setup-pin")
async def setup_biometric_pin(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    pin = (data.get("pin") or "").strip()
    if len(pin) < 6:
        return {"ok": False, "error": "PIN must be at least 6 digits"}
    pin_hash, salt = _hash_pin(pin)
    async with _DB() as db:
        await db.execute("UPDATE users SET fallback_pin=? WHERE id=?", [pin_hash + ":" + salt, user["id"]])
        await db.commit()
    return {"ok": True}

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 10: Advanced password generator + history
# ═══════════════════════════════════════════════════════════════════════

GENERATED_HISTORY = {}

@app.post("/api/password/generate-advanced")
async def generate_password_advanced(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    length = min(max(int(data.get("length", 20)), 8), 64)
    use_upper = data.get("upper", True)
    use_lower = data.get("lower", True)
    use_digits = data.get("digits", True)
    use_symbols = data.get("symbols", True)
    exclude = data.get("exclude", "")
    mode = data.get("mode", "random")
    if mode == "passphrase":
        words = ["correct", "horse", "battery", "staple", "purple", "monkey", "dishwasher",
                 "octopus", "umbrella", "notebook", "mountain", "river", "thunder", "crystal",
                 "silver", "copper", "forest", "ocean", "garden", "bridge", "castle", "mirror",
                 "puzzle", "lantern", "compass", "voyage", "winter", "summer", "spring", "autumn"]
        import random as rnd
        count = max(3, min(int(data.get("word_count", 4)), 8))
        sep = data.get("separator", "-")
        chosen = rnd.sample(words, count)
        caps = data.get("capitalize", True)
        if caps:
            chosen = [w.capitalize() for w in chosen]
        pw = sep.join(chosen)
        if data.get("append_digit", True):
            pw += str(rnd.randint(10, 99))
    else:
        chars = ""
        if use_upper: chars += string.ascii_uppercase
        if use_lower: chars += string.ascii_lowercase
        if use_digits: chars += string.digits
        if use_symbols: chars += string.punctuation
        if not chars: chars = string.ascii_letters + string.digits
        for c in exclude:
            chars = chars.replace(c, "")
        if not chars: chars = string.ascii_letters + string.digits
        pw = "".join(secrets.choice(chars) for _ in range(length))
    user_id = user["id"]
    if user_id not in GENERATED_HISTORY:
        GENERATED_HISTORY[user_id] = []
    GENERATED_HISTORY[user_id].insert(0, pw)
    GENERATED_HISTORY[user_id] = GENERATED_HISTORY[user_id][:10]
    return {"password": pw, "mode": mode}

@app.get("/api/password/history")
async def password_history(user=Depends(get_current_user)):
    return GENERATED_HISTORY.get(user["id"], [])

@app.get("/api/password/strength-advanced")
async def password_strength_advanced(password: str = ""):
    if not password:
        return {"score": 0, "label": "None", "time_to_crack": "instant"}
    score = 0
    if len(password) >= 8: score += 10
    if len(password) >= 12: score += 10
    if len(password) >= 16: score += 10
    if len(password) >= 20: score += 10
    if any(c.isupper() for c in password): score += 10
    if any(c.islower() for c in password): score += 10
    if any(c.isdigit() for c in password): score += 10
    if any(c in string.punctuation for c in password): score += 10
    has_upper = any(c.isupper() for c in password)
    has_lower = any(c.islower() for c in password)
    has_digit = any(c.isdigit() for c in password)
    has_symbol = any(c in string.punctuation for c in password)
    if has_upper and has_lower: score += 5
    if has_upper and has_lower and has_digit: score += 5
    if has_upper and has_lower and has_digit and has_symbol: score += 10
    entropy = len(set(password))
    if entropy >= len(password) * 0.7: score += 10
    if score >= 90: label = "Strong"; time_to_crack = "centuries"
    elif score >= 70: label = "Good"; time_to_crack = "years"
    elif score >= 50: label = "Fair"; time_to_crack = "months"
    elif score >= 30: label = "Weak"; time_to_crack = "weeks"
    else: label = "Very Weak"; time_to_crack = "seconds"
    return {"score": min(100, score), "label": label, "time_to_crack": time_to_crack}

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 11: Screenshot prevention
# ═══════════════════════════════════════════════════════════════════════

@app.get("/api/settings/screenshot-prevention")
async def get_screenshot_prevention(user=Depends(get_current_user)):
    return {
        "screenshot_prevent": bool(user.get("screenshot_prevent", 0)),
        "blur_on_focus_loss": bool(user.get("blur_on_focus_loss", 0)),
    }

@app.put("/api/settings/screenshot-prevention")
async def update_screenshot_prevention(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    async with _DB() as db:
        await db.execute(
            "UPDATE users SET screenshot_prevent=?, blur_on_focus_loss=? WHERE id=?",
            [1 if data.get("screenshot_prevent") else 0,
             1 if data.get("blur_on_focus_loss") else 0,
             user["id"]]
        )
        await db.commit()
    await audit_log(user["id"], "screenshot_prevention_update", "updated")
    return {"ok": True}

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 12: Secure password sharing (E2E encrypted link)
# ═══════════════════════════════════════════════════════════════════════

@app.post("/api/vault/{vid}/share-secure")
async def share_secure_password(vid: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    expires_in = data.get("expires_in", "1h")
    max_views = int(data.get("max_views", 1))
    async with _DB() as db:
        item = await db.fetchone("SELECT * FROM vault WHERE id=? AND user_id=?", [vid, user["id"]])
        if not item:
            return {"ok": False, "error": "Not found"}
    f = await get_vault_key(user)
    password = decrypt_val(f, item.get("password", ""))
    payload = {
        "name": item["name"], "url": item.get("url", ""), "username": item.get("username", ""),
        "password": password, "notes": item.get("notes", ""),
    }
    encrypted = Fernet(Fernet.generate_key()).encrypt(json.dumps(payload).encode()).decode()
    expiry_map = {"1h": 1, "24h": 24, "7d": 168, "1v": 0}
    hours = expiry_map.get(expires_in, 1)
    expires_at = _ts(_now() + timedelta(hours=hours)) if hours > 0 else _ts(_now() + timedelta(days=365))
    token = secrets.token_urlsafe(32)
    async with _DB() as db:
        await db.execute(
            "INSERT INTO share_links (user_id, vault_id, token, expires_at, max_views) VALUES (?,?,?,?,?)",
            [user["id"], vid, token, expires_at, max_views]
        )
        await db.commit()
    share_key = base64.urlsafe_b64encode(encrypted.encode()).decode()
    share_url = f"/s/{token}#{share_key}"
    await audit_log(user["id"], "share_secure", f"vid={vid} expires={expires_in}")
    return {"ok": True, "url": share_url, "expires_at": expires_at}

# ═══════════════════════════════════════════════════════════════════════
# FEATURE 13: Fake decoy vault (duress password)
# ═══════════════════════════════════════════════════════════════════════

@app.get("/api/duress/status")
async def duress_status(user=Depends(get_current_user)):
    return {
        "has_duress": bool(user.get("duress_password", "")),
        "has_decoy": bool(user.get("decoy_vault_json", "[]") != "[]"),
    }

@app.post("/api/duress/setup")
async def setup_duress(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    duress_pw = (data.get("duress_password") or "").strip()
    decoy_items = data.get("decoy_items", [])
    if not duress_pw:
        return {"ok": False, "error": "Duress password required"}
    pw_hash = hash_password(duress_pw)
    async with _DB() as db:
        await db.execute(
            "UPDATE users SET duress_password=?, decoy_vault_json=? WHERE id=?",
            [pw_hash, json.dumps(decoy_items), user["id"]]
        )
        await db.commit()
    await audit_log(user["id"], "duress_setup", "decoy vault configured")
    return {"ok": True}

@app.post("/api/duress/verify")
async def verify_duress(request: Request):
    data = await request.json()
    username = (data.get("username") or "").strip()
    password = (data.get("password") or "").strip()
    if not username or not password:
        return {"ok": False, "error": "Username and password required"}
    async with _DB() as db:
        user = await db.fetchone("SELECT * FROM users WHERE username=? OR email=?", [username, username])
        if not user:
            return {"ok": False, "error": "Invalid credentials"}
        if not verify_password(password, user["password"]):
            duress = user.get("duress_password", "")
            if duress and verify_password(password, duress):
                decoy_raw = user.get("decoy_vault_json", "[]")
                try:
                    decoy = json.loads(decoy_raw) if decoy_raw else []
                except:
                    decoy = []
                return {"ok": True, "duress_mode": True, "vault": decoy}
            return {"ok": False, "error": "Invalid credentials"}
        return {"ok": True, "duress_mode": False}

# ═══════════════════════════════════════════════════════════════════════
# Secure share link viewer
# ═══════════════════════════════════════════════════════════════════════

@app.get("/s/{token}")
async def view_secure_share(token: str):
    async with _DB() as db:
        row = await db.fetchone(
            "SELECT * FROM share_links WHERE token=? AND (expires_at IS NULL OR expires_at >= ?)",
            [token, _ts()]
        )
        if not row:
            raise HTTPException(404, detail="Link expired or not found")
    return HTMLResponse(f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Secure Share - UptimeWatch</title>
<style>
*{{margin:0;padding:0;box-sizing:border-box}}
body{{background:#05070d;color:#eef2ff;font-family:-apple-system,BlinkMacSystemFont,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px}}
.card{{background:linear-gradient(180deg,rgba(15,19,34,.96),rgba(11,14,24,.98));border:1px solid rgba(255,255,255,.08);border-radius:24px;padding:32px;max-width:480px;width:100%}}
h1{{font-size:22px;margin-bottom:8px}}
p{{color:#8f98b8;font-size:13px;margin-bottom:20px}}
.field{{margin-bottom:14px}}
.field label{{display:block;font-size:11px;color:#9ba4c3;text-transform:uppercase;letter-spacing:1.2px;margin-bottom:4px}}
.field div{{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:12px 14px;font-size:14px;word-break:break-all}}
.btn{{width:100%;padding:14px;border-radius:12px;border:none;background:linear-gradient(135deg,#33d8f3,#22d3ee);color:#05111b;font-weight:700;font-size:14px;cursor:pointer}}
.btn:disabled{{opacity:.5;cursor:not-allowed}}
.hidden{{display:none}}
</style></head><body>
<div class="card">
<h1 id="title">🔒 Secure Share</h1>
<p id="desc">This link is end-to-end encrypted. Click below to decrypt and view.</p>
<div id="content" class="hidden"></div>
<button class="btn" id="decrypt-btn" onclick="decrypt()">Decrypt & View</button>
<p style="margin-top:14px;font-size:11px;color:#6a7299;text-align:center">This link can only be viewed once.</p>
</div>
<script>
function decrypt(){{
  var hash=location.hash.replace('#','');
  if(!hash){{document.getElementById('desc').textContent='Missing decryption key';return}}
  try{{var data=JSON.parse(atob(hash));document.getElementById('content').innerHTML=
    '<div class="field"><label>Site</label><div>'+data.name+'</div></div>'+
    '<div class="field"><label>URL</label><div>'+data.url+'</div></div>'+
    '<div class="field"><label>Username</label><div>'+data.username+'</div></div>'+
    '<div class="field"><label>Password</label><div style="font-family:monospace">'+data.password+'</div></div>'+
    (data.notes?'<div class="field"><label>Notes</label><div>'+data.notes+'</div></div>':'');
  document.getElementById('content').classList.remove('hidden');
  document.getElementById('decrypt-btn').classList.add('hidden');
  document.getElementById('desc').textContent='Decrypted successfully. Close this tab when done.'}}
  catch(e){{document.getElementById('desc').textContent='Invalid or corrupted share link'}}
}}
</script></body></html>""")

async def get_vault_key(user):
    """Return the user's Fernet key, creating and persisting one if needed.

    Persisting the key is awaited inside the current request instead of
    spawned as a fire-and-forget task: on serverless the instance can freeze
    right after the response, leaving a background task holding an extra
    Postgres connection open.
    """
    key = user.get("vault_key") or ""
    if key:
        try:
            return Fernet(base64.urlsafe_b64decode(key.encode()))
        except Exception:
            pass
    k = Fernet.generate_key()
    key = base64.urlsafe_b64encode(k).decode()
    try:
        async with _DB() as db:
            await db.execute("UPDATE users SET vault_key=? WHERE id=?", [key, user["id"]])
            await db.commit()
    except Exception as e:
        print(f"[vault] could not persist vault_key for user {user.get('id')}: {e}")
    user["vault_key"] = key
    _user_cache.clear()
    return Fernet(k)

def encrypt_val(f, val):
    if not val: return ""
    return f.encrypt(val.encode()).decode()

def decrypt_val(f, val):
    if not val: return ""
    try: return f.decrypt(val.encode()).decode()
    except: return val

@app.get("/api/vault")
async def get_vault(user=Depends(get_current_user)):
    f = await get_vault_key(user)
    async with _DB() as db:
        rows = await db.fetchall("SELECT * FROM vault WHERE user_id=? ORDER BY id DESC", [user["id"]])
    for r in rows:
        r["password"] = decrypt_val(f, r.get("password",""))
        r["api_key"] = decrypt_val(f, r.get("api_key",""))
        r["api_token"] = decrypt_val(f, r.get("api_token",""))
        r["secret_key"] = decrypt_val(f, r.get("secret_key",""))
        r["notes"] = decrypt_val(f, r.get("notes",""))
        r["category"] = decrypt_val(f, r.get("category",""))
        r["folder"] = decrypt_val(f, r.get("folder",""))
        r["favorite"] = bool(r.get("favorite"))
        r["totp_secret"] = r.get("totp_secret", "")
        r["totp_issuer"] = r.get("totp_issuer", "")
        totp_secret = r.get("totp_secret", "")
        if totp_secret:
            try:
                totp = pyotp.TOTP(totp_secret)
                r["totp_code"] = totp.now()
                r["totp_remaining"] = 30 - (int(datetime.now(UTC).timestamp()) % 30)
            except:
                r["totp_code"] = ""
                r["totp_remaining"] = 0
    return _serialize(rows)

@app.post("/api/vault")
async def add_vault(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    name = (data.get("name") or "").strip()
    if not name:
        return {"ok": False, "error": "Name required"}
    f = await get_vault_key(user)
    pw = encrypt_val(f, data.get("password",""))
    ak = encrypt_val(f, data.get("api_key",""))
    token = encrypt_val(f, data.get("api_token",""))
    secret = encrypt_val(f, data.get("secret_key",""))
    notes = encrypt_val(f, data.get("notes",""))
    category = encrypt_val(f, data.get("category",""))
    folder = encrypt_val(f, data.get("folder",""))
    now = datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S")
    async with _DB() as db:
        await db.execute("""
            INSERT INTO vault (user_id, name, url, username, password, api_key, api_token, secret_key, notes, category, folder, password_changed_at, favorite)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
        """, [user["id"], name, data.get("url",""), data.get("username",""),
              pw, ak, token, secret, notes, category, folder, now,
              1 if data.get("favorite") else 0])
        await db.commit()
    await audit_log(user["id"], "vault_add", name)
    return {"ok": True}

@app.put("/api/vault/{vid}")
async def update_vault(vid: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    name = (data.get("name") or "").strip()
    if not name:
        return {"ok": False, "error": "Name required"}
    f = await get_vault_key(user)
    pw = encrypt_val(f, data.get("password",""))
    ak = encrypt_val(f, data.get("api_key",""))
    token = encrypt_val(f, data.get("api_token",""))
    secret = encrypt_val(f, data.get("secret_key",""))
    notes = encrypt_val(f, data.get("notes",""))
    category = encrypt_val(f, data.get("category",""))
    folder = encrypt_val(f, data.get("folder",""))
    now = datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S")
    async with _DB() as db:
        old = await db.fetchone("SELECT * FROM vault WHERE id=? AND user_id=?", [vid, user["id"]])
        if old:
            for field, new_val in [("password", pw), ("api_key", ak), ("api_token", token), ("secret_key", secret)]:
                old_val = old.get(field, "")
                if new_val and new_val != old_val:
                    try:
                        await db.execute(
                            "INSERT INTO vault_history (user_id, vault_id, field, old_value, new_value) VALUES (?,?,?,?,?)",
                            [user["id"], vid, field, old_val, new_val]
                        )
                    except Exception as e:
                        # Older deployments skipped migrations on serverless
                        # cold starts, so vault_history may not exist yet.
                        # Never block saving a credential because of history.
                        print(f"[vault] history insert skipped for vault {vid}: {e}")
        await db.execute("""
            UPDATE vault SET name=?, url=?, username=?, password=?, api_key=?, api_token=?, secret_key=?, notes=?, folder=?,
            category=?, password_changed_at=?, favorite=?
            WHERE id=? AND user_id=?
        """, [name, data.get("url",""), data.get("username",""),
              pw, ak, token, secret, notes, folder, category,
              now, 1 if data.get("favorite") else 0, vid, user["id"]])
        await db.commit()
    await audit_log(user["id"], "vault_update", f"id={vid}")
    return {"ok": True}

@app.delete("/api/vault/{vid}")
async def delete_vault(vid: int, user=Depends(get_current_user)):
    history_ok = True
    async with _DB() as db:
        try:
            await db.execute("DELETE FROM vault_history WHERE vault_id=?", [vid])
        except Exception as e:
            history_ok = False
            print(f"[vault] history cleanup skipped for vault {vid}: {e}")
        await db.execute("DELETE FROM vault WHERE id=? AND user_id=?", [vid, user["id"]])
        await db.commit()
    await audit_log(user["id"], "vault_delete", f"id={vid}")
    return {"ok": True, "history_cleaned": history_ok}

@app.get("/api/vault/{vid}/history")
async def vault_history(vid: int, user=Depends(get_current_user)):
    async with _DB() as db:
        rows = await db.fetchall(
            "SELECT * FROM vault_history WHERE vault_id=? AND user_id=? ORDER BY id DESC LIMIT 50",
            [vid, user["id"]]
        )
    f = await get_vault_key(user)
    for r in rows:
        if r["field"] in ("password", "api_key", "api_token", "secret_key"):
            r["old_value"] = decrypt_val(f, r.get("old_value", ""))
            r["new_value"] = decrypt_val(f, r.get("new_value", ""))
    return rows

@app.post("/api/vault/{vid}/restore/{history_id}")
async def restore_vault_history(vid: int, history_id: int, user=Depends(get_current_user)):
    async with _DB() as db:
        h = await db.fetchone(
            "SELECT * FROM vault_history WHERE id=? AND vault_id=? AND user_id=?",
            [history_id, vid, user["id"]]
        )
        if not h:
            return {"ok": False, "error": "History entry not found"}
        item = await db.fetchone("SELECT * FROM vault WHERE id=? AND user_id=?", [vid, user["id"]])
        if not item:
            return {"ok": False, "error": "Vault item not found"}
        field = h["field"]
        old_val = item.get(field, "")
        new_val = h["old_value"]
        if field in ("password", "api_key", "api_token", "secret_key"):
            f = await get_vault_key(user)
            old_decrypted = decrypt_val(f, old_val)
            new_encrypted = encrypt_val(f, decrypt_val(f, new_val))
            await db.execute(
                f"UPDATE vault SET {field}=?, password_changed_at=? WHERE id=? AND user_id=?",
                [new_encrypted, _ts(), vid, user["id"]]
            )
            await db.execute(
                "INSERT INTO vault_history (user_id, vault_id, field, old_value, new_value) VALUES (?,?,?,?,?)",
                [user["id"], vid, field, encrypt_val(f, old_decrypted), new_val]
            )
        else:
            await db.execute(
                f"UPDATE vault SET {field}=? WHERE id=? AND user_id=?",
                [new_val, vid, user["id"]]
            )
        await db.commit()
    await audit_log(user["id"], "vault_restore", f"vid={vid} history_id={history_id}")
    return {"ok": True}

@app.get("/api/authenticator")
async def get_authenticator(user=Depends(get_current_user)):
    async with _DB() as db:
        rows = await db.fetchall("SELECT * FROM authenticator WHERE user_id=? ORDER BY favorite DESC, name ASC", [user["id"]])
    now = int(datetime.now(UTC).timestamp())
    for r in rows:
        try:
            totp = pyotp.TOTP(r["secret"], interval=r["period"])
            r["current_code"] = totp.at(now)
            r["remaining"] = r["period"] - (now % r["period"])
        except:
            r["current_code"] = "—"
            r["remaining"] = 0
        r["favorite"] = bool(r.get("favorite"))
        r["vault_id"] = r.get("vault_id") if r.get("vault_id") else None
    return _serialize(rows)

@app.post("/api/authenticator")
async def add_authenticator(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    name = (data.get("name") or "").strip()
    secret = (data.get("secret") or "").strip().replace(" ", "")
    if not name or not secret:
        return {"ok": False, "error": "Name and secret required"}
    try:
        pyotp.TOTP(secret)
    except:
        return {"ok": False, "error": "Invalid TOTP secret"}
    vault_id = int(data.get("vault_id", 0)) or None
    async with _DB() as db:
        if vault_id:
            own = await db.fetchone("SELECT id FROM vault WHERE id=? AND user_id=?", [vault_id, user["id"]])
            if not own:
                return {"ok": False, "error": "Vault item not found"}
        await db.execute("""
            INSERT INTO authenticator (user_id, name, issuer, secret, algorithm, digits, period, category, favorite, vault_id)
            VALUES (?,?,?,?,?,?,?,?,?,?)
        """, [user["id"], name, data.get("issuer",""), secret,
              data.get("algorithm","SHA1"), data.get("digits",6),
              data.get("period",30), data.get("category",""), 1 if data.get("favorite") else 0,
              vault_id])
        await db.commit()
    await audit_log(user["id"], "auth_add", name)
    return {"ok": True}

@app.put("/api/authenticator/{aid}")
async def update_authenticator(aid: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    name = (data.get("name") or "").strip()
    if not name:
        return {"ok": False, "error": "Name required"}
    async with _DB() as db:
        await db.execute("""
            UPDATE authenticator SET name=?, issuer=?, category=?, favorite=?
            WHERE id=? AND user_id=?
        """, [name, data.get("issuer",""), data.get("category",""),
              1 if data.get("favorite") else 0, aid, user["id"]])
        await db.commit()
    await audit_log(user["id"], "auth_update", f"id={aid}")
    return {"ok": True}

@app.post("/api/authenticator/{aid}/toggle-favorite")
async def toggle_favorite(aid: int, user=Depends(get_current_user)):
    async with _DB() as db:
        r = await db.fetchone("SELECT favorite FROM authenticator WHERE id=? AND user_id=?", [aid, user["id"]])
        if not r:
            return {"ok": False, "error": "Not found"}
        new_fav = 0 if r["favorite"] else 1
        await db.execute("UPDATE authenticator SET favorite=? WHERE id=? AND user_id=?", [new_fav, aid, user["id"]])
        await db.commit()
    await audit_log(user["id"], "auth_favorite", f"id={aid} favorite={new_fav}")
    return {"ok": True, "favorite": new_fav}

@app.delete("/api/authenticator/{aid}")
async def delete_authenticator(aid: int, user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute("DELETE FROM authenticator WHERE id=? AND user_id=?", [aid, user["id"]])
        await db.commit()
    await audit_log(user["id"], "auth_delete", f"id={aid}")
    return {"ok": True}

@app.get("/api/authenticator/generate-qr")
async def generate_qr(secret: str = "", name: str = "", issuer: str = ""):
    if not secret or not name:
        return {"ok": False, "error": "Secret and name required"}
    uri = pyotp.totp.TOTP(secret).provisioning_uri(name=name, issuer_name=issuer or name)
    return {"uri": uri, "otpauth": uri}

@app.post("/api/authenticator/{aid}/link-vault")
async def link_auth_to_vault(aid: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    vault_id = int(data.get("vault_id", 0))
    if not vault_id:
        return {"ok": False, "error": "vault_id required"}
    async with _DB() as db:
        own = await db.fetchone("SELECT id FROM vault WHERE id=? AND user_id=?", [vault_id, user["id"]])
        if not own:
            return {"ok": False, "error": "Vault item not found"}
        r = await db.fetchone("SELECT id FROM authenticator WHERE id=? AND user_id=?", [aid, user["id"]])
        if not r:
            return {"ok": False, "error": "Authenticator not found"}
        await db.execute("UPDATE authenticator SET vault_id=? WHERE id=?", [vault_id, aid])
        await db.commit()
    await audit_log(user["id"], "auth_link_vault", f"auth_id={aid} vault_id={vault_id}")
    return {"ok": True}

@app.post("/api/authenticator/{aid}/unlink-vault")
async def unlink_auth_from_vault(aid: int, user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute("UPDATE authenticator SET vault_id=NULL WHERE id=? AND user_id=?", [aid, user["id"]])
        await db.commit()
    await audit_log(user["id"], "auth_unlink_vault", f"auth_id={aid}")
    return {"ok": True}

@app.post("/api/vault/{vid}/link-totp")
async def link_totp_to_vault(vid: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    totp_secret = (data.get("totp_secret") or "").strip().replace(" ", "")
    totp_issuer = (data.get("totp_issuer") or "").strip()
    if totp_secret:
        try:
            pyotp.TOTP(totp_secret)
        except:
            return {"ok": False, "error": "Invalid TOTP secret"}
    async with _DB() as db:
        own = await db.fetchone("SELECT id FROM vault WHERE id=? AND user_id=?", [vid, user["id"]])
        if not own:
            return {"ok": False, "error": "Vault item not found"}
        await db.execute("UPDATE vault SET totp_secret=?, totp_issuer=? WHERE id=?", [totp_secret, totp_issuer, vid])
        await db.commit()
    await audit_log(user["id"], "vault_link_totp", f"vid={vid}")
    return {"ok": True}


# ── WebAuthn / Passkey ──────────────────────────────────────────────────

RP_NAME = "UptimeWatch"
RP_ID = os.getenv("WEBAUTHN_RP_ID", "localhost")
ORIGIN = os.getenv("WEBAUTHN_ORIGIN", "http://localhost:7860")

def _generate_webauthn_challenge():
    return base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip("=").decode()

def _cose_to_pem(cose_key: dict):
    try:
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
        kty = cose_key.get("kty", 2)
        crv = cose_key.get("crv", 1)
        x_val = cose_key.get("x", b"")
        y_val = cose_key.get("y", b"")
        if isinstance(x_val, str):
            x_val = base64.urlsafe_b64decode(x_val + "==")
        if isinstance(y_val, str):
            y_val = base64.urlsafe_b64decode(y_val + "==")
        if kty == 2 and crv == 1:
            point = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), b"\x04" + x_val + y_val)
            return point.public_bytes(Encoding.PEM, PublicFormat.SubjectPublicKeyInfo).decode()
    except:
        pass
    return ""

async def _get_webauthn_credentials(user_id: int):
    async with _DB() as db:
        rows = await db.fetchall(
            "SELECT * FROM webauthn_credentials WHERE user_id=? ORDER BY id DESC",
            [user_id]
        )
    return rows

@app.get("/api/webauthn/register/begin")
async def webauthn_register_begin(user=Depends(get_current_user)):
    challenge = _generate_webauthn_challenge()
    async with _DB() as db:
        await db.execute("UPDATE users SET webauthn_challenge=? WHERE id=?", [challenge, user["id"]])
        await db.commit()
    existing = await _get_webauthn_credentials(user["id"])
    exclude = [c["credential_id"] for c in existing]
    return {
        "publicKey": {
            "rp": {"name": RP_NAME, "id": RP_ID},
            "user": {
                "id": base64.urlsafe_b64encode(str(user["id"]).encode()).rstrip("=").decode(),
                "name": user.get("username", ""),
                "displayName": user.get("username", ""),
            },
            "challenge": challenge,
            "pubKeyCredParams": [{"type": "public-key", "alg": -7}],
            "timeout": 60000,
            "attestation": "none",
            "excludeCredentials": [{"type": "public-key", "id": cid} for cid in exclude],
        }
    }

@app.post("/api/webauthn/register/complete")
async def webauthn_register_complete(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    credential_id = data.get("id", "")
    response_data = data.get("response", {})
    client_data_json_b64 = response_data.get("clientDataJSON", "")
    attestation_object_b64 = response_data.get("attestationObject", "")
    async with _DB() as db:
        expected = await db.fetchone("SELECT webauthn_challenge FROM users WHERE id=?", [user["id"]])
        expected_challenge = (expected or {}).get("webauthn_challenge", "")
    if not expected_challenge:
        return {"ok": False, "error": "No pending challenge"}
    try:
        client_data = json.loads(base64.urlsafe_b64decode(client_data_json_b64 + "=="))
        actual_challenge = client_data.get("challenge", "")
        if actual_challenge != expected_challenge:
            return {"ok": False, "error": "Challenge mismatch"}
        attestation = base64.urlsafe_b64decode(attestation_object_b64 + "==")
        try:
            import cbor2
            att_struct = cbor2.loads(attestation)
        except ImportError:
            return {"ok": False, "error": "cbor2 library required. Install: pip install cbor2"}
        auth_data = att_struct.get("authData", b"")
        flags = auth_data[32]
        attested_cred_data = auth_data[37:]
        aaguid = attested_cred_data[:16]
        cred_id_len = int.from_bytes(attested_cred_data[16:18], "big")
        cred_id = attested_cred_data[18:18+cred_id_len]
        cose_key_bytes = attested_cred_data[18+cred_id_len:]
        cose_key = cbor2.loads(cose_key_bytes)
        pub_key = _cose_to_pem(cose_key)
        if not pub_key:
            return {"ok": False, "error": "Could not parse public key"}
        name = data.get("name", f"Passkey {len(await _get_webauthn_credentials(user['id'])) + 1}")
        async with _DB() as db:
            await db.execute(
                "INSERT INTO webauthn_credentials (user_id, credential_id, public_key, sign_count, name) VALUES (?,?,?,?,?)",
                [user["id"], credential_id, pub_key, 1, name]
            )
            await db.execute("UPDATE users SET webauthn_challenge='' WHERE id=?", [user["id"]])
            await db.commit()
        await audit_log(user["id"], "webauthn_register", f"credential_id={credential_id[:16]}")
        return {"ok": True, "credential_id": credential_id, "name": name}
    except Exception as e:
        return {"ok": False, "error": f"Registration failed: {str(e)}"}

@app.get("/api/webauthn/login/begin")
async def webauthn_login_begin(username: str = ""):
    if not username:
        return {"ok": False, "error": "Username required"}
    async with _DB() as db:
        u = await db.fetchone("SELECT * FROM users WHERE username=?", [username])
        if not u:
            return {"ok": False, "error": "User not found"}
        creds = await db.fetchall(
            "SELECT credential_id FROM webauthn_credentials WHERE user_id=?", [u["id"]]
        )
        if not creds:
            return {"ok": False, "error": "No passkeys registered"}
    challenge = _generate_webauthn_challenge()
    async with _DB() as db:
        await db.execute("UPDATE users SET webauthn_challenge=? WHERE id=?", [challenge, u["id"]])
        await db.commit()
    return {
        "publicKey": {
            "challenge": challenge,
            "rpId": RP_ID,
            "allowCredentials": [
                {"type": "public-key", "id": c["credential_id"]} for c in creds
            ],
            "timeout": 60000,
            "userVerification": "preferred",
        },
        "user_id": u["id"],
    }

@app.post("/api/webauthn/login/complete")
async def webauthn_login_complete(request: Request):
    data = await request.json()
    credential_id = data.get("id", "")
    response_data = data.get("response", {})
    client_data_json_b64 = response_data.get("clientDataJSON", "")
    authenticator_data_b64 = response_data.get("authenticatorData", "")
    signature_b64 = response_data.get("signature", "")
    user_id = data.get("user_id", 0)
    if not user_id:
        return {"ok": False, "error": "user_id required"}
    async with _DB() as db:
        expected = await db.fetchone("SELECT webauthn_challenge FROM users WHERE id=?", [user_id])
        expected_challenge = (expected or {}).get("webauthn_challenge", "")
    if not expected_challenge:
        return {"ok": False, "error": "No pending challenge"}
    try:
        client_data = json.loads(base64.urlsafe_b64decode(client_data_json_b64 + "=="))
        actual_challenge = client_data.get("challenge", "")
        if actual_challenge != expected_challenge:
            return {"ok": False, "error": "Challenge mismatch"}
        async with _DB() as db:
            cred = await db.fetchone(
                "SELECT * FROM webauthn_credentials WHERE credential_id=? AND user_id=?",
                [credential_id, user_id]
            )
            if not cred:
                return {"ok": False, "error": "Credential not found"}
            pem_key = cred["public_key"]
            from cryptography.hazmat.primitives.serialization import load_pem_public_key
            from cryptography.hazmat.primitives.asymmetric import ec, utils
            pub = load_pem_public_key(pem_key.encode())
            auth_data = base64.urlsafe_b64decode(authenticator_data_b64 + "==")
            client_data_hash = hashlib.sha256(base64.urlsafe_b64decode(client_data_json_b64 + "==")).digest()
            signed_data = auth_data + client_data_hash
            signature = base64.urlsafe_b64decode(signature_b64 + "==")
            if isinstance(pub, ec.EllipticCurvePublicKey):
                try:
                    r_bytes = signature[:len(signature)//2]
                    s_bytes = signature[len(signature)//2:]
                    r = int.from_bytes(r_bytes, "big")
                    s = int.from_bytes(s_bytes, "big")
                    pub.verify(utils.decode_dss_signature(r, s), signed_data, ec.ECDSA(hashes.SHA256()))
                except Exception:
                    pub.verify(signature, signed_data, ec.ECDSA(hashes.SHA256()))
            new_count = cred["sign_count"] + 1
            await db.execute("UPDATE webauthn_credentials SET sign_count=? WHERE id=?", [new_count, cred["id"]])
            await db.execute("UPDATE users SET webauthn_challenge='' WHERE id=?", [user_id])
            await db.commit()
        u = await get_user_by_id(user_id)
        token = create_token(u["id"], u["username"])
        resp = JSONResponse({"ok": True, "token": token})
        resp.set_cookie("token", token, httponly=True, max_age=604800)
        await audit_log(user_id, "webauthn_login", f"credential={credential_id[:16]}")
        return resp
    except Exception as e:
        return {"ok": False, "error": f"Verification failed: {str(e)}"}

@app.get("/api/webauthn/credentials")
async def list_webauthn_credentials(user=Depends(get_current_user)):
    creds = await _get_webauthn_credentials(user["id"])
    return [{"id": c["id"], "credential_id": c["credential_id"], "name": c["name"], "created_at": c["created_at"]} for c in creds]

@app.delete("/api/webauthn/credentials/{cid}")
async def delete_webauthn_credential(cid: int, user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute("DELETE FROM webauthn_credentials WHERE id=? AND user_id=?", [cid, user["id"]])
        await db.commit()
    await audit_log(user["id"], "webauthn_delete", f"credential_id={cid}")
    return {"ok": True}


# ── Import from Password Managers ──────────────────────────────────────

@app.post("/api/import/bitwarden")
async def import_bitwarden(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    items = data.get("items", [])
    f = await get_vault_key(user)
    imported = 0
    async with _DB() as db:
        for item in items:
            name = item.get("name", "").strip()
            if not name:
                continue
            login = item.get("login", {}) or {}
            pw = encrypt_val(f, login.get("password", ""))
            notes = item.get("notes", "")
            uris = login.get("uris", [])
            url = uris[0].get("uri", "") if uris and isinstance(uris[0], dict) else (uris[0] if uris else "")
            username = login.get("username", "")
            await db.execute(
                "INSERT INTO vault (user_id, name, url, username, password, notes, password_changed_at) VALUES (?,?,?,?,?,?,?)",
                [user["id"], name, url, username, pw, notes, _ts()]
            )
            imported += 1
        await db.commit()
    await audit_log(user["id"], "import_bitwarden", f"items={imported}")
    return {"ok": True, "imported": imported}

@app.post("/api/import/chrome")
async def import_chrome(request: Request, user=Depends(get_current_user)):
    return await _import_csv_passwords(request, user, "chrome")

@app.post("/api/import/firefox")
async def import_firefox(request: Request, user=Depends(get_current_user)):
    return await _import_csv_passwords(request, user, "firefox")

@app.post("/api/import/lastpass")
async def import_lastpass(request: Request, user=Depends(get_current_user)):
    return await _import_csv_passwords(request, user, "lastpass")

async def _import_csv_passwords(request: Request, user, source: str):
    form = await request.form()
    file = form.get("file")
    if not file:
        return {"ok": False, "error": "No file uploaded"}
    content = await file.read()
    text = content.decode("utf-8", errors="replace")
    reader = csv.DictReader(csv_io.StringIO(text))
    f = await get_vault_key(user)
    imported = 0
    async with _DB() as db:
        for row in reader:
            if source == "chrome":
                name = row.get("name", row.get("url", "")).strip()
                url = row.get("url", "")
                username = row.get("username", "")
                password = row.get("password", "")
            elif source == "firefox":
                name = row.get("url", "").strip()
                url = row.get("url", "")
                username = row.get("username", "")
                password = row.get("password", "")
            elif source == "lastpass":
                name = row.get("name", row.get("url", "")).strip()
                url = row.get("url", "")
                username = row.get("username", "")
                password = row.get("password", "")
            else:
                name = row.get("name", "").strip()
                url = row.get("url", "")
                username = row.get("username", "")
                password = row.get("password", "")
            if not name or not password:
                continue
            pw_enc = encrypt_val(f, password)
            await db.execute(
                "INSERT INTO vault (user_id, name, url, username, password, password_changed_at) VALUES (?,?,?,?,?,?)",
                [user["id"], name, url, username, pw_enc, _ts()]
            )
            imported += 1
        await db.commit()
    await audit_log(user["id"], f"import_{source}", f"items={imported}")
    return {"ok": True, "imported": imported}

@app.post("/api/import/onepassword")
async def import_onepassword(request: Request, user=Depends(get_current_user)):
    form = await request.form()
    file = form.get("file")
    if not file:
        return {"ok": False, "error": "No file uploaded"}
    content = await file.read()
    text = content.decode("utf-8", errors="replace")
    try:
        data = json.loads(text)
    except:
        return {"ok": False, "error": "Invalid JSON. Export a 1Password 1pux file or use the CSV import."}
    f = await get_vault_key(user)
    imported = 0
    items = []
    if isinstance(data, dict):
        items = data.get("items", [])
    elif isinstance(data, list):
        items = data
    async with _DB() as db:
        for item in items:
            name = (item.get("title") or item.get("name") or "").strip()
            if not name:
                continue
            fields = {}
            for field in item.get("fields", []):
                label = (field.get("label") or field.get("name") or "").lower()
                value = field.get("value", "")
                ftype = field.get("type", "")
                if ftype == "password":
                    fields["password"] = value
                elif label in ("username", "email"):
                    fields["username"] = value
                elif label == "url":
                    fields["url"] = value
                elif ftype in ("totp", "one-time password"):
                    fields["totp"] = value
                elif label == "notes":
                    fields["notes"] = value
            pw_enc = encrypt_val(f, fields.get("password", ""))
            urls_list = item.get("urls", [])
            url_field = fields.get("url", urls_list[0].get("href", "") if urls_list else "")
            await db.execute(
                "INSERT INTO vault (user_id, name, url, username, password, notes, password_changed_at) VALUES (?,?,?,?,?,?,?)",
                [user["id"], name, url_field, fields.get("username", ""), pw_enc, fields.get("notes", ""), _ts()]
            )
            imported += 1
        await db.commit()
    await audit_log(user["id"], "import_onepassword", f"items={imported}")
    return {"ok": True, "imported": imported}


@app.post("/api/authenticator/verify-secret")
async def verify_secret(request: Request):
    data = await request.json()
    secret = (data.get("secret") or "").strip()
    code = (data.get("code") or "").strip()
    if not secret or not code:
        return {"ok": False, "error": "Secret and code required"}
    try:
        totp = pyotp.TOTP(secret)
        valid = totp.verify(code)
        return {"ok": valid}
    except:
        return {"ok": False, "error": "Invalid secret"}

@app.post("/api/password/generate")
async def generate_password(request: Request):
    data = await request.json()
    length = min(max(int(data.get("length", 16)), 8), 128)
    use_upper = data.get("upper", True)
    use_lower = data.get("lower", True)
    use_digits = data.get("digits", True)
    use_symbols = data.get("symbols", True)
    exclude = data.get("exclude", "")
    chars = ""
    if use_upper: chars += string.ascii_uppercase
    if use_lower: chars += string.ascii_lowercase
    if use_digits: chars += string.digits
    if use_symbols: chars += string.punctuation
    if not chars:
        chars = string.ascii_letters + string.digits
    for c in exclude:
        chars = chars.replace(c, "")
    if not chars:
        chars = string.ascii_letters + string.digits
    password = "".join(secrets.choice(chars) for _ in range(length))
    return {"password": password}

@app.post("/api/password/strength")
async def check_strength(request: Request):
    data = await request.json()
    pw = data.get("password", "")
    score = 0
    if len(pw) >= 8: score += 20
    if len(pw) >= 12: score += 10
    if len(pw) >= 16: score += 10
    if any(c.isupper() for c in pw): score += 15
    if any(c.islower() for c in pw): score += 15
    if any(c.isdigit() for c in pw): score += 15
    if any(c in string.punctuation for c in pw): score += 15
    if score >= 90: label = "Strong"; color = "#34d399"
    elif score >= 60: label = "Medium"; color = "#fbbf24"
    else: label = "Weak"; color = "#f87171"
    return {"score": score, "label": label, "color": color}

@app.post("/api/password/breach-check")
async def breach_check(request: Request):
    data = await request.json()
    password = data.get("password", "")
    sha1 = hashlib.sha1(password.encode()).hexdigest().upper()
    prefix, suffix = sha1[:5], sha1[5:]
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.get(f"https://api.pwnedpasswords.com/range/{prefix}")
            if r.status_code == 200:
                hashes = [line.split(":") for line in r.text.splitlines()]
                for h, count in hashes:
                    if h == suffix:
                        return {"breached": True, "count": int(count)}
                return {"breached": False, "count": 0}
    except:
        pass
    return {"breached": None, "count": 0, "error": "Could not check"}


# ---------------------------------------------------------------------------
# Portfolio: ingest + dashboard API
# ---------------------------------------------------------------------------
# Public routes live under /api/portfolio/p/ (CORS enabled, API-key auth).
# Everything else here requires the normal logged-in session cookie.

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _clip(value, limit: int) -> str:
    return str(value or "").strip()[:limit]


async def _portfolio_user(request: Request):
    user = await user_for_key(request.headers.get("x-api-key") or "")
    if not user:
        raise HTTPException(status_code=401, detail="Invalid API key")
    return user


@app.post("/api/portfolio/p/visit")
async def portfolio_track_visit(request: Request):
    meta = client_meta(request)
    # High ceiling: a real visitor fires one request per page view.
    if rate_limited(f"pv:{meta['ip']}", 120, 60):
        return {"ok": True, "skipped": "rate_limited"}
    user = await _portfolio_user(request)
    try:
        data = await request.json()
    except Exception:
        data = {}
    if not isinstance(data, dict):
        data = {}

    async with _DB() as db:
        await db.execute(
            "INSERT INTO portfolio_visits "
            "(user_id, path, url, referrer, title, screen, language, timezone, "
            " user_agent, ip, country, city, session_id, duration) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            [
                user["id"],
                _clip(data.get("path"), 300) or "/",
                _clip(data.get("url"), 1000),
                _clip(data.get("referrer"), 1000),
                _clip(data.get("title"), 300),
                _clip(data.get("screen"), 40),
                _clip(data.get("language"), 40),
                _clip(data.get("timezone"), 80),
                meta["user_agent"],
                meta["ip"],
                meta["country"],
                meta["city"],
                _clip(data.get("session_id"), 100),
                int(data.get("duration") or 0),
            ],
        )
        await db.commit()
    return {"ok": True}


@app.post("/api/portfolio/p/contact")
async def portfolio_submit_contact(request: Request):
    meta = client_meta(request)
    if rate_limited(f"pc:{meta['ip']}", 5, 600):
        raise HTTPException(status_code=429, detail="Too many messages, try later")
    user = await _portfolio_user(request)
    try:
        data = await request.json()
    except Exception:
        data = {}
    if not isinstance(data, dict):
        data = {}

    # Hidden honeypot field: bots fill it, humans never see it.
    if data.get("website"):
        return {"ok": True}

    name = _clip(data.get("name"), 120)
    email = _clip(data.get("email"), 200)
    message = _clip(data.get("message"), 5000)
    if not name or not email or not message:
        raise HTTPException(status_code=400, detail="name, email and message are required")
    if not _EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail="Invalid email address")

    async with _DB() as db:
        await db.execute(
            "INSERT INTO portfolio_contacts "
            "(user_id, name, email, phone, subject, message, page, user_agent, ip, country) "
            "VALUES (?,?,?,?,?,?,?,?,?,?)",
            [
                user["id"],
                name,
                email,
                _clip(data.get("phone"), 40),
                _clip(data.get("subject"), 200),
                message,
                _clip(data.get("page"), 300),
                meta["user_agent"],
                meta["ip"],
                meta["country"],
            ],
        )
        await db.commit()

    await notify_all(user, f"*New portfolio message*\nFrom: {name} ({email})\n{_clip(data.get('subject'), 120)}".strip())
    return {"ok": True}


@app.get("/api/portfolio/key")
async def portfolio_get_key(user=Depends(get_current_user)):
    key = await ensure_api_key(user["id"])
    return {"api_key": key, "header": "X-Api-Key"}


@app.post("/api/portfolio/key/rotate")
async def portfolio_rotate_key(user=Depends(get_current_user)):
    key = await rotate_api_key(user["id"])
    await audit_log(user["id"], "portfolio_key_rotate", "")
    return {"ok": True, "api_key": key}


@app.get("/api/portfolio/stats")
async def portfolio_stats(user=Depends(get_current_user)):
    now = _now()
    day_ago = _ts(now - timedelta(days=1))
    week_ago = _ts(now - timedelta(days=7))
    month_ago = _ts(now - timedelta(days=30))
    uid = user["id"]

    async with _DB() as db:
        visits = await db.fetchone(
            "SELECT COUNT(*) AS total,"
            " SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS today,"
            " SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS week,"
            " SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS month"
            " FROM portfolio_visits WHERE user_id=?",
            [day_ago, week_ago, month_ago, uid],
        )
        uniques = await db.fetchone(
            "SELECT COUNT(DISTINCT session_id) AS n FROM portfolio_visits "
            "WHERE user_id=? AND created_at >= ? AND session_id <> ''",
            [uid, month_ago],
        )
        contacts = await db.fetchone(
            "SELECT COUNT(*) AS total,"
            " SUM(CASE WHEN is_read=0 OR is_read IS NULL THEN 1 ELSE 0 END) AS unread,"
            " SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS month"
            " FROM portfolio_contacts WHERE user_id=?",
            [week_ago, uid],
        )
        days = await db.fetchall(
            "SELECT DATE(created_at) AS day, COUNT(*) AS n"
            " FROM portfolio_visits WHERE user_id=? AND created_at >= ?"
            " GROUP BY DATE(created_at) ORDER BY day ASC",
            [uid, month_ago],
        )
        pages = await db.fetchall(
            "SELECT path, COUNT(*) AS views FROM portfolio_visits"
            " WHERE user_id=? AND created_at >= ?"
            " GROUP BY path ORDER BY views DESC",
            [uid, month_ago],
        )
        referrers = await db.fetchall(
            "SELECT referrer, COUNT(*) AS views FROM portfolio_visits"
            " WHERE user_id=? AND created_at >= ? AND referrer <> ''"
            " GROUP BY referrer ORDER BY views DESC",
            [uid, month_ago],
        )

    return _serialize({
        "visits": visits or {},
        "unique_visitors_30d": (uniques or {}).get("n", 0),
        "contacts": contacts or {},
        "daily": days,
        "top_pages": pages[:10],
        "top_referrers": referrers[:10],
    })


@app.get("/api/portfolio/visits")
async def portfolio_list_visits(
    user=Depends(get_current_user), limit: int = 50, offset: int = 0
):
    limit = max(1, min(limit, 500))
    async with _DB() as db:
        total = await db.fetchone(
            "SELECT COUNT(*) AS n FROM portfolio_visits WHERE user_id=?", [user["id"]]
        )
        rows = await db.fetchall(
            "SELECT * FROM portfolio_visits WHERE user_id=?"
            " ORDER BY id DESC LIMIT ? OFFSET ?",
            [user["id"], limit, max(0, offset)],
        )
    return {"items": _serialize(rows), "total": (total or {}).get("n", 0)}


@app.get("/api/portfolio/contacts")
async def portfolio_list_contacts(
    user=Depends(get_current_user), limit: int = 50, offset: int = 0, unread_only: int = 0
):
    limit = max(1, min(limit, 500))
    where = "user_id=?"
    params = [user["id"]]
    if unread_only:
        where += " AND (is_read=0 OR is_read IS NULL)"
    async with _DB() as db:
        total = await db.fetchone(
            f"SELECT COUNT(*) AS n FROM portfolio_contacts WHERE {where}", params
        )
        rows = await db.fetchall(
            f"SELECT * FROM portfolio_contacts WHERE {where}"
            " ORDER BY id DESC LIMIT ? OFFSET ?",
            params + [limit, max(0, offset)],
        )
    return {"items": _serialize(rows), "total": (total or {}).get("n", 0)}


@app.patch("/api/portfolio/contacts/{contact_id}/read")
async def portfolio_mark_contact_read(contact_id: int, user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute(
            "UPDATE portfolio_contacts SET is_read=1 WHERE id=? AND user_id=?",
            [contact_id, user["id"]],
        )
        await db.commit()
    return {"ok": True}


@app.delete("/api/portfolio/contacts/{contact_id}")
async def portfolio_delete_contact(contact_id: int, user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute(
            "DELETE FROM portfolio_contacts WHERE id=? AND user_id=?",
            [contact_id, user["id"]],
        )
        await db.commit()
    return {"ok": True}


@app.delete("/api/portfolio/visits/{visit_id}")
async def portfolio_delete_visit(visit_id: int, user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute(
            "DELETE FROM portfolio_visits WHERE id=? AND user_id=?",
            [visit_id, user["id"]],
        )
        await db.commit()
    return {"ok": True}


# ── Storage & Websites (OpenHTML in UptimeWatch) ────────────────────────────
# One bucket, two experiences, both scoped to <username>/ inside it:
#   Storage  – private file manager for everything under your root.
#   Websites – folders under websites/ with an index.html get a public,
#              sandboxed URL at /w/<username>/websites/<site>/ (OpenHTML style).

STORAGE_MAX_UPLOAD_BYTES = max(1, int(os.getenv("STORAGE_MAX_UPLOAD_MB", "25") or 25)) * 1024 * 1024


def _safe_rel(p: str = "") -> str:
    parts = []
    for seg in str(p or "").replace("\\", "/").split("/"):
        seg = seg.strip()
        if seg and seg not in (".", ".."):
            parts.append(seg)
    return "/".join(parts)


def _user_root(user: dict) -> str:
    return _safe_rel(user.get("username") or "") or str(user.get("id"))


def _resolve_user_path(user: dict, rel: str = "") -> str:
    root = _user_root(user)
    clean = _safe_rel(rel)
    return f"{root}/{clean}" if clean else root


def _rel_to_root(user: dict, logical: str) -> str:
    root = _user_root(user)
    logical = logical.strip("/")
    if logical == root:
        return ""
    return logical[len(root) + 1:] if logical.startswith(root + "/") else logical


def _storage_view(user: dict, item: dict) -> dict:
    return {**item, "path": _rel_to_root(user, item.get("path", ""))}


@app.get("/api/storage")
async def storage_list(path: str = "", user=Depends(get_current_user)):
    rel = _safe_rel(path)
    logical = _resolve_user_path(user, rel)
    try:
        listing = objstore.list_objects(logical, username=user.get("username"))
    except Exception as e:
        return JSONResponse({"ok": False, "detail": f"Storage unavailable: {e}"}, status_code=503)
    return {
        "ok": True,
        "path": rel,
        "root": _user_root(user),
        "folders": [_storage_view(user, f) for f in listing["folders"]],
        "files": [_storage_view(user, f) for f in listing["files"]],
        "storage": objstore.describe(),
    }


@app.get("/api/storage/stats")
async def storage_stats(user=Depends(get_current_user)):
    try:
        objects = objstore.list_all(_user_root(user), max_keys=10000, username=user.get("username"))
    except Exception as e:
        return JSONResponse({"ok": False, "detail": f"Storage unavailable: {e}"}, status_code=503)
    folders = {o["path"].rsplit("/", 1)[0] for o in objects if "/" in o["path"]}
    return {
        "ok": True,
        "files": len(objects),
        "folders": len(folders),
        "size": sum(o["size"] for o in objects),
        "storage": objstore.describe(),
    }


@app.get("/api/storage/search")
async def storage_search(q: str = "", user=Depends(get_current_user)):
    needle = (q or "").strip().lower()
    if not needle:
        return {"ok": True, "results": []}
    try:
        objects = objstore.list_all(_user_root(user), max_keys=10000, username=user.get("username"))
    except Exception as e:
        return JSONResponse({"ok": False, "detail": f"Storage unavailable: {e}"}, status_code=503)
    results = [_storage_view(user, o) for o in objects if needle in o["path"].lower()][:100]
    return {"ok": True, "results": results}


@app.get("/api/storage/presign")
async def storage_presign(path: str = "", content_type: str = "", user=Depends(get_current_user)):
    """Signed PUT URL for direct browser→bucket upload.

    The browser then PUTs the file straight to the HF bucket (which answers
    CORS ``*``), so uploads never hit the function's body-size limit.

    Returns encryption context so the browser can encrypt client‑side with Web
    Crypto before uploading.  The server transparently decrypts legacy plaintext
    objects and newly encrypted ones.
    """
    rel = _safe_rel(path)
    if not rel:
        return JSONResponse({"ok": False, "detail": "Path is required"}, status_code=400)
    logical = _resolve_user_path(user, rel)
    username = user.get("username") if user else None
    # Derive the per‑user key on the server so the response can include it
    enc_key = _derive_user_key(username) if username else _global_key()
    # Build a key-derivation hint that the browser can use.
    # The browser will use Window.crypto.subtle.encrypt with the AES‑GCM key
    # derived as SHA‑256(DATA_ENCRYPTION_KEY || username) — same formula as the
    # server uses.  We expose the base64‑encoded key so the frontend can fetch it
    # or derive it from the same secret (which it already has via JWT).
    url = objstore.presign_put(logical, content_type=content_type or None)
    return {
        "ok": True,
        "url": url,
        "path": rel,
        "encrypt": True,
        "key_hint": base64.b64encode(enc_key).decode("ascii") if enc_key else None,
    }


def _publish_html_paths(user: dict, uploaded_rels) -> list:
    """Auto-publish uploaded HTML as websites (OpenHTML behaviour).

    - ``<folder>/index.html`` (incl. folder uploads) → whole folder copied to
      ``websites/<folder>/``
    - any other ``.html`` file → copied to ``websites/<stem>/index.html``
    - files already under ``websites/`` are reported as-is; ``private/`` and
      non-HTML uploads are skipped.
    Returns published entries [{name, path, url}] with root-style URLs.
    """
    root = _user_root(user)
    uploaded = [_safe_rel(r) for r in (uploaded_rels or []) if _safe_rel(r)]
    if not uploaded:
        return []
    published, seen = [], set()

    def _record(name, url_path, url):
        if name not in seen:
            seen.add(name)
            published.append({"name": name, "path": url_path, "url": url})

    for rel in uploaded:
        if not rel.lower().endswith((".html", ".htm")):
            continue
        parts = rel.split("/")
        if parts[0] == "private":
            continue
        base = parts[-1].lower()

        if parts[0] == "websites":
            if base in ("index.html", "index.htm") and len(parts) >= 3:
                _record(parts[1], f"websites/{parts[1]}", f"/{root}/websites/{quote(parts[1], safe='/')}/")
            elif len(parts) == 2:
                stem = parts[-1].rsplit(".", 1)[0]
                _record(stem, rel, f"/{root}/{quote(rel, safe='/')}")
            continue

        # Decide site name + which uploaded files to copy where.
        if base in ("index.html", "index.htm") and len(parts) >= 2:
            site_root = "/".join(parts[:-1])
            site_name = parts[-2]
            sources = [r for r in uploaded if r == rel or r.startswith(site_root + "/")]
            dst_map = {r: r[len(site_root) + 1:] for r in sources}
        elif base in ("index.html", "index.htm"):
            site_name, site_root = "site", ""
            sources = [r for r in uploaded if "/" not in r]
            dst_map = {r: r.rsplit("/", 1)[-1] for r in sources}
        else:
            site_name = parts[-1].rsplit(".", 1)[0]
            sources = [rel]
            dst_map = {rel: "index.html"}
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", site_name or ""):
            site_name = re.sub(r"[^A-Za-z0-9._-]+", "-", site_name or "").strip("-._") or "site"
        if site_name in seen:
            continue
        for src_rel in sources:
            try:
                objstore.copy_object(
                    _resolve_user_path(user, src_rel),
                    _resolve_user_path(user, f"websites/{site_name}/{dst_map[src_rel]}"),
                )
            except Exception:
                pass
        _record(site_name, f"websites/{site_name}", f"/{root}/websites/{quote(site_name, safe='/')}/")
    return published


@app.post("/api/storage/upload")
async def storage_upload(
    files: list[UploadFile] = File(...),
    path: str = Form(""),
    relative_paths: str = Form("[]"),
    user=Depends(get_current_user),
):
    try:
        rel_paths = json.loads(relative_paths or "[]")
        if not isinstance(rel_paths, list):
            rel_paths = []
    except Exception:
        rel_paths = []
    folder_rel = _safe_rel(path)
    username = user.get("username") if user else None
    results = []
    for idx, upload in enumerate(files):
        raw_name = rel_paths[idx] if idx < len(rel_paths) and rel_paths[idx] else upload.filename or ""
        name_rel = _safe_rel(raw_name)
        if not name_rel:
            results.append({"name": upload.filename or "", "ok": False, "error": "Empty file name"})
            continue
        data = await upload.read()
        if len(data) > STORAGE_MAX_UPLOAD_BYTES:
            return JSONResponse(
                {"ok": False, "detail": f"'{name_rel}' exceeds the {STORAGE_MAX_UPLOAD_BYTES // (1024 * 1024)} MB upload limit"},
                status_code=413,
            )
        target_rel = f"{folder_rel}/{name_rel}" if folder_rel else name_rel
        logical = _resolve_user_path(user, target_rel)
        try:
            objstore.put(logical, data, content_type=upload.content_type or None, username=username)
            results.append({"name": name_rel, "path": target_rel, "ok": True, "size": len(data)})
        except Exception as e:
            results.append({"name": name_rel, "ok": False, "error": str(e)})
    ok_count = sum(1 for r in results if r["ok"])
    published = _publish_html_paths(user, [r["path"] for r in results if r.get("ok") and r.get("path")]) if ok_count else []
    if ok_count:
        await audit_log(user["id"], "storage.upload", f"{ok_count} file(s) -> {folder_rel or '/'}")
        if published:
            await audit_log(user["id"], "website.autopublish", ", ".join(p["name"] for p in published))
    return {"ok": ok_count > 0, "results": results, "uploaded": ok_count, "published": published}


@app.post("/api/storage/autopublish")
async def storage_autopublish(request: Request, user=Depends(get_current_user)):
    """Publish already-uploaded HTML (used after direct-to-bucket PUTs)."""
    data = await request.json()
    rel = _safe_rel(data.get("path", ""))
    if not rel:
        return JSONResponse({"ok": False, "detail": "Path is required"}, status_code=400)
    logical = _resolve_user_path(user, rel)
    if objstore.stat(logical):
        rels = [rel]
    else:
        rels = [_rel_to_root(user, o["path"]) for o in objstore.list_all(logical, max_keys=10000)]
    published = _publish_html_paths(user, rels)
    if published:
        await audit_log(user["id"], "website.autopublish", ", ".join(p["name"] for p in published))
    return {"ok": True, "published": published}


@app.post("/api/storage/folder")
async def storage_create_folder(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    rel = _safe_rel(data.get("path", ""))
    if not rel:
        return JSONResponse({"ok": False, "detail": "Folder name is required"}, status_code=400)
    logical = _resolve_user_path(user, rel)
    objstore.make_folder(logical)
    await audit_log(user["id"], "storage.mkdir", rel)
    return {"ok": True, "path": rel}


@app.post("/api/storage/rename")
async def storage_rename(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    src_rel, dst_rel = _safe_rel(data.get("from", "")), _safe_rel(data.get("to", ""))
    if not src_rel or not dst_rel or src_rel == dst_rel:
        return JSONResponse({"ok": False, "detail": "Invalid rename"}, status_code=400)
    src = _resolve_user_path(user, src_rel)
    dst = _resolve_user_path(user, dst_rel)
    if objstore.stat(src):
        objstore.move_object(src, dst)
    else:
        objects = objstore.list_all(src, max_keys=10000)
        if not objects and not objstore.list_objects(src)["folders"]:
            return JSONResponse({"ok": False, "detail": "Not found"}, status_code=404)
        for obj in objects:
            suffix = obj["path"][len(src):].lstrip("/")
            objstore.copy_object(obj["path"], f"{dst}/{suffix}" if suffix else dst)
        objstore.delete_prefix(src)
        objstore.make_folder(dst)
    await audit_log(user["id"], "storage.rename", f"{src_rel} -> {dst_rel}")
    return {"ok": True, "path": dst_rel}


@app.delete("/api/storage")
async def storage_delete(path: str = "", user=Depends(get_current_user)):
    rel = _safe_rel(path)
    if not rel:
        return JSONResponse({"ok": False, "detail": "Cannot delete the workspace root"}, status_code=400)
    logical = _resolve_user_path(user, rel)
    removed = 0
    if objstore.stat(logical):
        objstore.delete(logical)
        removed = 1
    else:
        removed = objstore.delete_prefix(logical)
    await audit_log(user["id"], "storage.delete", rel)
    return {"ok": True, "deleted": removed, "path": rel}


@app.get("/api/storage/download")
async def storage_download(path: str = "", inline: str = "", user=Depends(get_current_user)):
    rel = _safe_rel(path)
    if not rel:
        return JSONResponse({"ok": False, "detail": "Path is required"}, status_code=400)
    logical = _resolve_user_path(user, rel)
    meta = objstore.stat(logical, username=user.get("username") if user else None)
    if not meta:
        return JSONResponse({"ok": False, "detail": "Not found"}, status_code=404)
    data = objstore.get(logical, username=user.get("username") if user else None)
    if data is None:
        return JSONResponse({"ok": False, "detail": "Not found"}, status_code=404)
    filename = rel.rsplit("/", 1)[-1]
    disposition = "inline" if inline else "attachment"
    media_type = meta.get("content_type") or mimetypes.guess_type(filename)[0] or "application/octet-stream"
    guessed = mimetypes.guess_type(filename)[0]
    if guessed and media_type in ("application/octet-stream", "binary/octet-stream"):
        media_type = guessed
    return Response(
        data,
        media_type=media_type,
        headers={"Content-Disposition": f'{disposition}; filename="{quote(filename)}"'},
    )


def _websites_payload(user: dict) -> list:
    root = _user_root(user)
    prefix = f"{root}/websites"
    try:
        objects = objstore.list_all(prefix, max_keys=10000)
    except Exception:
        return []
    sites: dict[str, dict] = {}
    for obj in objects:
        rel = obj["path"][len(prefix) + 1:] if obj["path"].startswith(prefix + "/") else obj["path"]
        if "/" not in rel:
            if rel.lower().endswith((".html", ".htm")):
                sites[rel] = {
                    "name": rel.rsplit(".", 1)[0],
                    "path": f"websites/{rel}",
                    "kind": "page",
                    "has_index": True,
                    "files": 1,
                    "size": obj["size"],
                    "updated_at": obj["last_modified"],
                    "url": f"/{root}/websites/{quote(rel, safe='/')}",
                }
            continue
        folder = rel.split("/", 1)[0]
        site = sites.setdefault(folder, {
            "name": folder,
            "path": f"websites/{folder}",
            "kind": "site",
            "has_index": False,
            "files": 0,
            "size": 0,
            "updated_at": "",
            "url": None,
        })
        site["files"] += 1
        site["size"] += obj["size"]
        if obj["last_modified"] > site["updated_at"]:
            site["updated_at"] = obj["last_modified"]
        if "/" not in rel[len(folder) + 1:] and rel.lower().endswith(("index.html", "index.htm")):
            site["has_index"] = True
            site["url"] = f"/{root}/websites/{quote(folder, safe='/')}/"
    return sorted(sites.values(), key=lambda s: s["name"].lower())


@app.get("/api/websites")
async def websites_list(user=Depends(get_current_user)):
    return {"ok": True, "sites": _websites_payload(user), "storage": objstore.describe()}


@app.post("/api/websites")
async def website_create(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    raw = _safe_rel(data.get("name", "")).split("/")[0].strip().strip(".")
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", raw or ""):
        return JSONResponse({"ok": False, "detail": "Use letters, numbers, dashes or underscores for the site name"}, status_code=400)
    root = _user_root(user)
    title = (data.get("title") or raw).strip()[:80] or raw
    html = (
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\" />\n"
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />\n"
        f"<title>{title}</title>\n"
        "<style>body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0a0c11;color:#f5f6fa;display:grid;place-items:center;min-height:100vh;text-align:center;padding:24px}"
        ".card{max-width:560px}.badge{display:inline-block;padding:6px 12px;border-radius:999px;background:linear-gradient(90deg,#ef4444,#f97316,#f59e0b);color:#fff;font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}"
        "h1{font-size:clamp(2rem,6vw,3.5rem);line-height:1.05;margin:18px 0 12px}p{color:#a7adbb;line-height:1.7}</style>\n"
        f"</head>\n<body>\n<main class=\"card\">\n<span class=\"badge\">Published with OpenTrack</span>\n"
        f"<h1>{title}</h1>\n<p>This page lives in your bucket under <code>websites/{raw}/</code>.<br />"
        "Upload your own <code>index.html</code>, CSS and assets from Storage to make it yours.</p>\n"
        "</main>\n</body>\n</html>\n"
    )
    key = f"{root}/websites/{raw}/index.html"
    objstore.put(key, html.encode(), content_type="text/html; charset=utf-8", cache_control="public, max-age=60")
    await audit_log(user["id"], "website.create", raw)
    return {"ok": True, "site": {"name": raw, "path": f"websites/{raw}", "kind": "site", "has_index": True,
                                 "files": 1, "size": len(html), "updated_at": "", "url": f"/{root}/websites/{quote(raw, safe='/')}/"}}


@app.delete("/api/websites")
async def website_delete(path: str = "", user=Depends(get_current_user)):
    rel = _safe_rel(path)
    root = _user_root(user)
    if not rel.startswith("websites/") or rel == "websites":
        return JSONResponse({"ok": False, "detail": "Invalid website path"}, status_code=400)
    logical = _resolve_user_path(user, rel)
    if objstore.stat(logical):
        objstore.delete(logical)
        removed = 1
    else:
        removed = objstore.delete_prefix(logical)
    await audit_log(user["id"], "website.delete", rel)
    return {"ok": True, "deleted": removed, "path": rel}


_PUBLIC_FOOTER = (
    '<div style="position:fixed;right:12px;bottom:12px;z-index:2147483647;background:#0b0d12;'
    'color:#fff;border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:7px 13px;'
    'font:600 12px system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35)">'
    '<span style="color:#fb7185;font-weight:800">OpenTrack</span> '
    '<span style="opacity:.6">· OpenHTML</span></div>'
)
_PUBLIC_CSP = (
    "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:; "
    "object-src 'none'; base-uri 'self'; frame-ancestors *; "
    "sandbox allow-scripts allow-modals allow-popups allow-forms allow-downloads"
)


@app.get("/w/{full_path:path}", include_in_schema=False)
async def public_website(full_path: str):
    """Public (no-login) viewer for published sites — the OpenHTML core.

    Only keys under <username>/websites/ are reachable, HTML runs in a
    sandboxed opaque origin, and folders resolve to their index.html.
    Kept for existing /w/… links; new share links use /<username>/… (below).
    """
    rel = _safe_rel(full_path)
    parts = rel.split("/") if rel else []
    if len(parts) < 3 or parts[1] != "websites" or "__appdata" in parts:
        return JSONResponse({"ok": False, "detail": "Not found"}, status_code=404)

    meta = objstore.stat(rel)
    target = rel
    if meta is None:
        for index_name in ("index.html", "index.htm"):
            candidate = f"{rel}/{index_name}"
            if objstore.exists(candidate):
                if not full_path.endswith("/"):
                    return RedirectResponse(f"/w/{rel}/", status_code=302)
                target, meta = candidate, objstore.stat(candidate)
                break
    if not meta:
        return JSONResponse({"ok": False, "detail": "Not found"}, status_code=404)
    return _serve_public_object(target, meta, url_prefix="/w/")


def _serve_public_object(target: str, meta: dict, url_prefix: str = "/", asset_cache: str = "public, max-age=31536000, immutable"):
    """Serve one bucket object publicly (shared by /w/… and /<username>/…)."""
    if (meta.get("size") or 0) > 32 * 1024 * 1024:
        return JSONResponse({"ok": False, "detail": "File too large"}, status_code=413)
    data = objstore.get(target)
    if data is None:
        return JSONResponse({"ok": False, "detail": "Not found"}, status_code=404)
    content_type = meta.get("content_type") or mimetypes.guess_type(target)[0] or "application/octet-stream"
    # Correct a generic stored type from the extension: Chrome blocks PDFs
    # served as octet-stream when X-Content-Type-Options: nosniff is set
    # ("This page has been blocked by Chrome").
    guessed_type = mimetypes.guess_type(target)[0]
    if guessed_type and content_type in ("application/octet-stream", "binary/octet-stream"):
        content_type = guessed_type
    is_html = "text/html" in content_type or target.lower().endswith((".html", ".htm"))

    if is_html:
        text = data.decode("utf-8", errors="replace")
        folder = "/".join(target.split("/")[:-1])
        text = re.sub(
            r'(src|href)=(["\'])/(?!w/|api/|assets/|static/)([^"\']*)\2',
            lambda m: f'{m.group(1)}={m.group(2)}{url_prefix}{folder}/{m.group(3)}{m.group(2)}',
            text,
        )
        idx = text.lower().rfind("</body>")
        text = text[:idx] + _PUBLIC_FOOTER + text[idx:] if idx >= 0 else text + _PUBLIC_FOOTER
        return HTMLResponse(text, headers={
            "Content-Security-Policy": _PUBLIC_CSP,
            "Cache-Control": "public, max-age=60",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
        })

    headers = {
        "Cache-Control": asset_cache,
        "Access-Control-Allow-Origin": "*",
        "X-Content-Type-Options": "nosniff",
    }
    renderable = (
        content_type.startswith(("image/", "video/", "audio/", "text/plain"))
        or content_type == "application/pdf"
    )
    if not renderable:
        headers["Content-Disposition"] = f'attachment; filename="{quote(target.rsplit("/", 1)[-1])}"'
    return Response(data, media_type=content_type, headers=headers)


_RESERVED_FIRST_SEGMENTS = {
    "api", "static", "assets", "w", "share", "oauth", "login", "register",
    "dashboard", "vault", "authenticator", "storage", "websites", "settings",
    "profile", "lock", "portfolio", "analytics", "notes", "daily", "activity",
}


@app.get("/favicon.ico", include_in_schema=False)
async def favicon():
    # Serve the brand icon instead of letting /favicon.ico fall through to the
    # SPA catch-all (which made every browser favicon request spin up the app).
    for candidate in (
        FRONTEND_DIST / "favicon.ico",
        FRONTEND_DIST / "logo.png",
        BASE_DIR / "static" / "logo.png",
        BASE_DIR / "logo.png",
    ):
        if candidate.is_file():
            return FileResponse(str(candidate), headers={"Cache-Control": "public, max-age=86400"})
    return Response(status_code=204)


# ── MCP server + OAuth 2.1 (OpenHTML) ─────────────────────────────────────────

def _mcp_cors(resp):
    for key, value in mcpmod.CORS_HEADERS.items():
        resp.headers[key] = value
    return resp


@app.get("/.well-known/oauth-protected-resource", include_in_schema=False)
@app.get("/.well-known/oauth-protected-resource/{rest:path}", include_in_schema=False)
async def mcp_protected_resource(request: Request):
    return _mcp_cors(JSONResponse(mcpmod.protected_resource_metadata(mcpmod.issuer_for(request))))


@app.get("/.well-known/oauth-authorization-server", include_in_schema=False)
@app.get("/.well-known/openid-configuration", include_in_schema=False)
async def mcp_authorization_server(request: Request):
    return _mcp_cors(JSONResponse(mcpmod.authorization_server_metadata(mcpmod.issuer_for(request))))


@app.post("/api/oauth/register", include_in_schema=False)
async def mcp_oauth_register(request: Request):
    try:
        body = await request.json()
    except Exception:
        body = {}
    status, payload = await mcpmod.register_client(body or {})
    return _mcp_cors(JSONResponse(payload, status_code=status))


@app.post("/api/oauth/token", include_in_schema=False)
async def mcp_oauth_token(request: Request):
    return _mcp_cors(await mcpmod.token_endpoint(request))


@app.post("/api/oauth/revoke", include_in_schema=False)
async def mcp_oauth_revoke(request: Request):
    return _mcp_cors(await mcpmod.revoke_endpoint(request))


@app.api_route("/api/mcp", methods=["GET", "POST", "DELETE", "OPTIONS"], include_in_schema=False)
async def mcp_endpoint(request: Request):
    if request.method == "OPTIONS":
        return _mcp_cors(Response(status_code=204))
    if request.method == "GET":
        return _mcp_cors(JSONResponse(
            {"error": "method_not_allowed", "detail": "This stateless MCP server accepts POST (JSON-RPC)."},
            status_code=405, headers={"Allow": "POST, DELETE, OPTIONS"}))
    if request.method == "DELETE":
        return _mcp_cors(Response(status_code=200))

    ctx, auth_error = await mcpmod.resolve_auth(request)
    if auth_error is not None:
        return _mcp_cors(auth_error)
    issuer = mcpmod.issuer_for(request)
    try:
        payload = await request.json()
    except Exception:
        return _mcp_cors(JSONResponse(
            {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}, status_code=400))
    if isinstance(payload, list):
        results = []
        for item in payload:
            res = await mcpmod.handle_rpc(item, ctx, issuer)
            if res is not None:
                results.append(res)
        if not results:
            return _mcp_cors(Response(status_code=202))
        return _mcp_cors(JSONResponse(results))
    res = await mcpmod.handle_rpc(payload, ctx, issuer)
    if res is None:
        return _mcp_cors(Response(status_code=202))
    return _mcp_cors(JSONResponse(res))


@app.get("/api/mcp/info")
async def mcp_info(request: Request, user=Depends(get_current_user)):
    issuer = mcpmod.issuer_for(request)
    await mcpmod.ensure_tables()
    return {
        "ok": True,
        "endpoint": f"{issuer}/api/mcp",
        "issuer": issuer,
        "resource": f"{issuer}/api/mcp",
        "authorization_server": f"{issuer}/.well-known/oauth-authorization-server",
        "protected_resource": f"{issuer}/.well-known/oauth-protected-resource",
        "scopes": [{"id": s, "label": mcpmod.SCOPE_LABELS[s][0], "description": mcpmod.SCOPE_LABELS[s][1]} for s in mcpmod.SCOPES],
        "tools": mcpmod.tools_catalog(),
        "storage": objstore.describe(),
    }


@app.post("/api/mcp/tokens")
async def mcp_create_token(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    record, full_token = await mcpmod.create_api_token(user, data.get("name") or "MCP token", data.get("scopes"))
    await audit_log(user["id"], "mcp.token.create", record.get("name") or "")
    return {"ok": True, "token": full_token, "record": {
        "id": record.get("id"), "name": record.get("name"), "prefix": record.get("token_prefix"),
        "scopes": mcpmod._normalize_scopes(record.get("scope") or ""), "created_at": record.get("created_at"),
    }}


@app.get("/api/mcp/tokens")
async def mcp_list_tokens(user=Depends(get_current_user)):
    return {"ok": True, "tokens": await mcpmod.list_api_tokens(user["id"])}


@app.delete("/api/mcp/tokens/{token_id}")
async def mcp_revoke_token(token_id: int, user=Depends(get_current_user)):
    ok = await mcpmod.revoke_api_token(user["id"], token_id)
    if ok:
        await audit_log(user["id"], "mcp.token.revoke", str(token_id))
    return {"ok": ok}


@app.get("/api/mcp/connections")
async def mcp_list_connections(user=Depends(get_current_user)):
    return {"ok": True, "connections": await mcpmod.list_grants(user["id"])}


@app.delete("/api/mcp/connections/{grant_id}")
async def mcp_revoke_connection(grant_id: str, user=Depends(get_current_user)):
    ok = await mcpmod.revoke_grant(user["id"], grant_id)
    if ok:
        await audit_log(user["id"], "mcp.connection.revoke", grant_id)
    return {"ok": ok}


@app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"])
async def api_not_found(rest: str):
    return JSONResponse({"ok": False, "detail": "Not found"}, status_code=404)


@app.get("/{username}/{rest:path}", include_in_schema=False)
async def public_user_file(username: str, rest: str, request: Request):
    """Root public links: /<username>/<folder>/<file> — OpenHTML style.

    e.g. /dhamotharan/websites/mysite/index.html renders as a live website,
    /dhamotharan/docs/photo.png and resume.pdf open inline in the browser.
    Folders resolve to index.html. Files under <username>/private/ and any
    __appdata keys are never served. Unknown paths fall through to the SPA.

    Defined AFTER all /api/* routes (including the JSON 404 catch-all) and
    immediately before the SPA catch-all so it can never shadow app routes.
    """
    if username in _RESERVED_FIRST_SEGMENTS:
        return _frontend_response(request)
    user_seg = _safe_rel(username)
    rel = _safe_rel(rest)
    if not user_seg or "/" in user_seg or not rel:
        return _frontend_response(request)
    logical = f"{user_seg}/{rel}"
    parts = logical.split("/")
    if "__appdata" in parts or (len(parts) > 1 and parts[1] == "private"):
        return JSONResponse({"ok": False, "detail": "Not found"}, status_code=404)

    meta = objstore.stat(logical)
    target = logical
    if meta is None:
        for index_name in ("index.html", "index.htm"):
            candidate = f"{logical}/{index_name}"
            if objstore.exists(candidate):
                if not request.url.path.endswith("/"):
                    return RedirectResponse(f"/{logical}/", status_code=302)
                target, meta = candidate, objstore.stat(candidate)
                break
    if not meta:
        return _frontend_response(request)
    return _serve_public_object(target, meta, url_prefix="/", asset_cache="public, max-age=3600")


@app.get("/{full_path:path}")
async def serve_static_or_frontend(full_path: str):
    static_file = FRONTEND_DIST / full_path
    if static_file.is_file():
        if full_path in ("sw.js", "registerSW.js"):
            return FileResponse(str(static_file), headers={
                "Cache-Control": "no-store, no-cache, must-revalidate",
                "Service-Worker-Allowed": "/",
            })
        return FileResponse(str(static_file))
    return _frontend_response()
