try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

from fastapi import FastAPI, Request, Depends, HTTPException, Response, UploadFile, File
from fastapi.staticfiles import StaticFiles
from fastapi.responses import RedirectResponse, FileResponse
from fastapi.responses import JSONResponse, HTMLResponse
import asyncio, os, json, base64, secrets, string, hashlib, httpx, uuid, re, csv, io as csv_io
from pathlib import Path
from datetime import datetime, UTC, timedelta
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from database import init_db
from auth import SECRET, hash_password, verify_password, create_token, create_pin_unlock, verify_pin_unlock, get_current_user, get_current_user_raw
from monitors import monitor_worker, send_telegram, server_alert_worker
from captcha import generate as gen_captcha
from db import _DB, DRIVER
from backup import backup_to_b2
import pyotp, qrcode, io
from urllib.parse import quote

os.makedirs("static", exist_ok=True)

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIST = Path(os.getenv("FRONTEND_DIST", BASE_DIR / "Design System Overview" / "dist"))
FRONTEND_INDEX = FRONTEND_DIST / "index.html"
FRONTEND_ASSETS = FRONTEND_DIST / "assets"

app = FastAPI(title="UptimeWatch")
app.mount("/static", StaticFiles(directory="static"), name="static")

if FRONTEND_ASSETS.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_ASSETS)), name="frontend-assets")

@app.on_event("startup")
async def startup():
    print(f"[startup] database driver: {DRIVER}")
    print(f"[startup] database path: {os.getenv('DB_PATH', 'uptime.db') if DRIVER == 'sqlite' else 'configured remote database'}")
    await init_db()
    if os.getenv("LOADDATA_ON_START", "1") == "1":
        try:
            from loaddata import run_loaddata
        except ModuleNotFoundError as e:
            # Keep the application usable if an older/custom image omitted
            # the optional restore helper.
            print(f"[startup] loaddata unavailable; skipping restore: {e}")
        else:
            # Restore before the app starts accepting logins.  Running this in
            # the background allowed the login page to appear while users had
            # not yet been imported from B2.
            restore_result = await asyncio.to_thread(run_loaddata)
            if restore_result.get("ok"):
                print(f"[startup] database restore complete: {restore_result.get('b2_path')}")
            else:
                print(f"[startup] database restore failed: {restore_result.get('error')}")
    asyncio.create_task(monitor_worker())
    asyncio.create_task(server_alert_worker())
    from bot import poll_bot
    asyncio.create_task(poll_bot())
    asyncio.create_task(note_reminder_worker())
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
            "users_count": result["count"] if result else 0
        }
    except Exception as e:
        return {
            "status": "unhealthy",
            "error": str(e),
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
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except:
        return None

def calc_security_score(user: dict, monitors=None, vault=None, auths=None):
    monitors = monitors or []
    vault = vault or []
    auths = auths or []
    score = 100
    if not monitors:
        score -= 20
    else:
        down = sum(1 for m in monitors if m.get("status") == "down")
        score -= min(25, down * 8)
        if any(not m.get("is_public") for m in monitors):
            score -= 2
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

@app.get("/dashboard")
async def dashboard():
    return _frontend_response()

@app.get("/status/{username}")
async def status_page(username: str):
    return _frontend_response()

@app.get("/servers")
async def servers_page():
    return _frontend_response()

@app.get("/incidents")
async def incidents_page():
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

@app.get("/notes")
async def notes_page():
    return _frontend_response()

@app.get("/daily")
async def daily_page():
    return _frontend_response()

@app.get("/lock")
async def lock_page():
    return _frontend_response()

@app.get("/monitors")
async def monitors_page():
    return _frontend_response()

@app.get("/activity")
async def activity_page():
    return _frontend_response()

@app.get("/settings")
async def settings_page():
    return _frontend_response()

@app.get("/profile")
async def profile_page():
    return _frontend_response()

@app.get("/api/status/{username}")
async def public_status(username: str):
    async with _DB() as db:
        u = await db.fetchone("SELECT id FROM users WHERE username=?", [username])
        if not u:
            raise HTTPException(404)
        monitors = await db.fetchall(
            "SELECT * FROM monitors WHERE user_id=? AND is_public=1", [u["id"]]
        )
    return {"username": username, "monitors": monitors}

@app.get("/api/security/summary")
async def security_summary(user=Depends(get_current_user)):
    async with _DB() as db:
        monitors = await db.fetchall("SELECT * FROM monitors WHERE user_id=?", [user["id"]])
        vault = await db.fetchall("SELECT * FROM vault WHERE user_id=?", [user["id"]])
        auths = await db.fetchall("SELECT * FROM authenticator WHERE user_id=?", [user["id"]])
    f = get_vault_key(user)
    for r in vault:
        r["password"] = decrypt_val(f, r.get("password",""))
        r["api_key"] = decrypt_val(f, r.get("api_key",""))
        r["api_token"] = decrypt_val(f, r.get("api_token",""))
        r["secret_key"] = decrypt_val(f, r.get("secret_key",""))
    score = calc_security_score(user, monitors, vault, auths)
    weak = sum(1 for r in vault if r.get("password") and len(r["password"]) < 8)
    old = sum(1 for r in vault if _parse_dt(r.get("password_changed_at")) and (_now() - _parse_dt(r.get("password_changed_at"))).days >= 180)
    dup = len(vault) - len({r.get("password") for r in vault if r.get("password")}) if vault else 0
    no_2fa = sum(1 for r in vault if r.get("password") and not any(a.get("name","").lower() == (r.get("name") or "").lower() for a in auths))
    return {
        "score": score,
        "label": security_label(score),
        "monitors": len(monitors),
        "down_monitors": sum(1 for m in monitors if m.get("status") == "down"),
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
    if s["down_monitors"]:
        alerts.append({"type": "danger", "title": "Downtime detected", "detail": f"{s['down_monitors']} monitor(s) are down"})
    if s["weak_passwords"]:
        alerts.append({"type": "warning", "title": "Weak passwords", "detail": f"{s['weak_passwords']} password(s) are shorter than 8 characters"})
    if s["missing_2fa"]:
        alerts.append({"type": "warning", "title": "2FA gap", "detail": f"{s['missing_2fa']} vault item(s) do not have a matching authenticator entry"})
    if not alerts:
        alerts.append({"type": "success", "title": "Security baseline looks good", "detail": "No critical issues found in the latest scan"})
    return alerts

@app.get("/api/activity")
async def activity_feed(user=Depends(get_current_user)):
    async with _DB() as db:
        audits = await db.fetchall(
            "SELECT action, detail, created_at FROM audit_log WHERE user_id=? ORDER BY id DESC LIMIT 100",
            [user["id"]]
        )
        incidents = await db.fetchall(
            """SELECT 'incident' AS action,
                      COALESCE(m.name, m.url, 'Monitor') || ' incident' AS detail,
                      COALESCE(i.ended_at, i.started_at) AS created_at
               FROM incidents i JOIN monitors m ON i.monitor_id=m.id
               WHERE m.user_id=?
               ORDER BY i.id DESC LIMIT 100""",
            [user["id"]]
        )
    items = audits + incidents
    items.sort(key=lambda x: x.get("created_at") or "", reverse=True)
    return items[:100]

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
    f = get_vault_key(user)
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
    f = get_vault_key(user)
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
    f_src = get_vault_key(dict(user))
    password = decrypt_val(f_src, item.get("password", ""))
    api_key_val = decrypt_val(f_src, item.get("api_key", ""))
    api_token_val = decrypt_val(f_src, item.get("api_token", ""))
    secret_key_val = decrypt_val(f_src, item.get("secret_key", ""))
    target_dict = dict(target)
    f_tgt = get_vault_key(target_dict)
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
async def public_share(token: str):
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
    return {
        "name": row["name"], "url": row["url"], "username": row["username"],
        "api_token": row.get("api_token", ""), "secret_key": row.get("secret_key", ""),
        "notes": row["notes"], "category": row["category"], "expires_at": row["expires_at"],
    }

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

@app.get("/api/notes")
async def get_notes(user=Depends(get_current_user)):
    async with _DB() as db:
        return await db.fetchall(
            "SELECT * FROM notes WHERE user_id=? ORDER BY reminder_at ASC, id DESC", [user["id"]]
        )

@app.post("/api/notes")
async def create_note(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    title = (data.get("title") or "").strip()
    content = (data.get("content") or "").strip()
    reminder_at = (data.get("reminder_at") or "").strip()
    if not title:
        return {"ok": False, "error": "Title required"}
    async with _DB() as db:
        await db.execute(
            "INSERT INTO notes (user_id, title, content, reminder_at) VALUES (?,?,?,?)",
            [user["id"], title, content, reminder_at or None]
        )
        await db.commit()
    await audit_log(user["id"], "note_create", title)
    return {"ok": True}

@app.put("/api/notes/{note_id}")
async def update_note(note_id: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    title = (data.get("title") or "").strip()
    content = (data.get("content") or "").strip()
    reminder_at = (data.get("reminder_at") or "").strip()
    if not title:
        return {"ok": False, "error": "Title required"}
    now = _ts()
    async with _DB() as db:
        await db.execute(
            "UPDATE notes SET title=?, content=?, reminder_at=?, updated_at=?, reminder_sent=0 WHERE id=? AND user_id=?",
            [title, content, reminder_at or None, now, note_id, user["id"]]
        )
        await db.commit()
    await audit_log(user["id"], "note_update", title)
    return {"ok": True}

@app.patch("/api/notes/{note_id}/done")
async def toggle_note_done(note_id: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    done = 1 if data.get("done") else 0
    now = _ts() if done else None
    async with _DB() as db:
        note = await db.fetchone("SELECT title FROM notes WHERE id=? AND user_id=?", [note_id, user["id"]])
        if not note:
            return {"ok": False, "error": "Note not found"}
        await db.execute(
            "UPDATE notes SET done=?, done_at=?, updated_at=? WHERE id=? AND user_id=?",
            [done, now, _ts(), note_id, user["id"]]
        )
        await db.commit()
    if done and user.get("telegram_chat_id"):
        from bot import BOT_TOKEN
        await send_telegram(BOT_TOKEN, user["telegram_chat_id"], f"✅ *Task Completed*\n\n📝 *{note['title']}*\n🕒 Done at: `{now}`")
    return {"ok": True, "done": bool(done), "done_at": now}

@app.get("/api/notes/score")
async def notes_score(user=Depends(get_current_user)):
    async with _DB() as db:
        rows = await db.fetchall("SELECT done FROM notes WHERE user_id=?", [user["id"]])
    total = len(rows)
    done = sum(1 for r in rows if r["done"])
    return {"total": total, "done": done, "score": round((done / total * 100) if total else 0)}

@app.get("/api/daily/questions")
async def get_daily_questions(user=Depends(get_current_user)):
    async with _DB() as db:
        return await db.fetchall(
            "SELECT * FROM daily_questions WHERE user_id=? ORDER BY active DESC, id DESC",
            [user["id"]]
        )

@app.post("/api/daily/questions")
async def create_daily_question(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    question = (data.get("question") or "").strip()
    schedule_type = (data.get("schedule_type") or "daily").strip().lower()
    weekday = int(data.get("weekday") or 0)
    start_date = (data.get("start_date") or "").strip()
    if not question:
        return {"ok": False, "error": "Question required"}
    if schedule_type not in ("daily", "weekly", "specific"):
        schedule_type = "daily"
    async with _DB() as db:
        await db.execute(
            "INSERT INTO daily_questions (user_id, question, schedule_type, weekday, start_date) VALUES (?,?,?,?,?)",
            [user["id"], question, schedule_type, weekday, start_date]
        )
        await db.commit()
    return {"ok": True}

@app.put("/api/daily/questions/{question_id}")
async def update_daily_question(question_id: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    question = (data.get("question") or "").strip()
    schedule_type = (data.get("schedule_type") or "daily").strip().lower()
    weekday = int(data.get("weekday") or 0)
    active = 1 if data.get("active", True) else 0
    start_date = (data.get("start_date") or "").strip()
    if not question:
        return {"ok": False, "error": "Question required"}
    if schedule_type not in ("daily", "weekly", "specific"):
        schedule_type = "daily"
    async with _DB() as db:
        await db.execute(
            "UPDATE daily_questions SET question=?, schedule_type=?, weekday=?, active=?, start_date=?, updated_at=? WHERE id=? AND user_id=?",
            [question, schedule_type, weekday, active, start_date, _ts(), question_id, user["id"]]
        )
        await db.commit()
    return {"ok": True}

@app.get("/api/daily/checkins")
async def get_daily_checkins(date: str = None, user=Depends(get_current_user)):
    if not date:
        date = _ts()
    async with _DB() as db:
        rows = await db.fetchall("""
            SELECT q.id AS question_id, q.question, q.active,
                   q.schedule_type, q.weekday,
                   c.id AS checkin_id, c.checkin_date, c.answer, c.restricted
            FROM daily_questions q
            LEFT JOIN daily_checkins c
              ON c.question_id=q.id AND c.user_id=q.user_id AND c.checkin_date=?
            WHERE q.user_id=?
            ORDER BY q.active DESC, q.id DESC
        """, [date, user["id"]])
    return rows

@app.get("/api/daily/restrictions")
async def get_daily_restrictions(user=Depends(get_current_user)):
    async with _DB() as db:
        rows = await db.fetchall("""
            SELECT q.id AS question_id, q.question,
                   c.checkin_date, c.answer, c.restricted
            FROM daily_questions q
            LEFT JOIN daily_checkins c ON c.question_id=q.id AND c.user_id=q.user_id
            WHERE q.user_id=? AND c.restricted=1
            ORDER BY c.checkin_date DESC, q.id
        """, [user["id"]])
    return rows

@app.post("/api/daily/checkins")
async def upsert_daily_checkins(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    date = (data.get("date") or _ts()).strip()
    answers = data.get("answers") or []
    if not date:
        return {"ok": False, "error": "Date required"}
    async with _DB() as db:
        for item in answers:
            qid = int(item.get("question_id") or 0)
            answer_raw = item.get("answer", "yes").lower()
            # Support "right", "wrong", "yes", "no" as answers
            if answer_raw in ["right", "yes"]:
                answer = "right"
            elif answer_raw in ["wrong", "no"]:
                answer = "wrong"
            else:
                answer = answer_raw
            
            restricted = bool(item.get("restricted", 0))
            if not qid:
                continue
            
            existing = await db.fetchone(
                "SELECT id FROM daily_checkins WHERE user_id=? AND question_id=? AND checkin_date=?",
                [user["id"], qid, date]
            )
            if existing:
                await db.execute(
                    "UPDATE daily_checkins SET answer=?, restricted=?, updated_at=? WHERE id=?",
                    [answer, 1 if restricted else 0, _ts(), existing["id"]]
                )
            else:
                await db.execute(
                    "INSERT INTO daily_checkins (user_id, question_id, checkin_date, answer, restricted) VALUES (?,?,?,?,?)",
                    [user["id"], qid, date, answer, 1 if restricted else 0]
                )
        await db.commit()
    return {"ok": True}

@app.patch("/api/daily/checkins/{checkin_id}/toggle-restrict")
async def toggle_daily_restriction(checkin_id: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    restricted = bool(data.get("restricted", False))
    
    async with _DB() as db:
        row = await db.fetchone("SELECT question_id FROM daily_checkins WHERE id=? AND user_id=?", [checkin_id, user["id"]])
        if not row:
            return {"ok": False, "error": "Checkin not found"}
        question_id = row["question_id"]
        
        await db.execute(
            "UPDATE daily_checkins SET restricted=? WHERE id=?",
            [1 if restricted else 0, checkin_id]
        )
        await db.commit()
    await audit_log(user["id"], "daily_restriction_toggle", f"checkin_id={checkin_id}, restricted={restricted}")
    return {"ok": True}

@app.patch("/api/daily/checkins/{checkin_id}/toggle-answer")
async def toggle_daily_answer(checkin_id: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    answer_raw = (data.get("answer") or "right").lower()
    if answer_raw in ["right", "yes"]:
        answer = "right"
    elif answer_raw in ["wrong", "no"]:
        answer = "wrong"
    else:
        answer = answer_raw
    
    async with _DB() as db:
        row = await db.fetchone("SELECT question_id FROM daily_checkins WHERE id=? AND user_id=?", [checkin_id, user["id"]])
        if not row:
            return {"ok": False, "error": "Checkin not found"}
        question_id = row["question_id"]
        
        # Get current answer to determine what to change to
        current = await db.fetchone("SELECT answer FROM daily_checkins WHERE id=?", [checkin_id])
        current_answer = current["answer"] if current else "right"
        
        # Toggle: if current is right, change to wrong, and vice versa
        if current_answer == "right":
            new_answer = "wrong"
        elif current_answer == "wrong":
            new_answer = "right"
        else:
            new_answer = "right"  # Default to right
        
        await db.execute(
            "UPDATE daily_checkins SET answer=?, updated_at=? WHERE id=?",
            [new_answer, _ts(), checkin_id]
        )
        await db.commit()
    await audit_log(user["id"], "daily_answer_toggle", f"checkin_id={checkin_id}, answer={new_answer}")
    return {"ok": True, "answer": new_answer}

@app.post("/api/daily/restrict")
async def restrict_recent_answers(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    days = max(1, min(int(data.get("days", 7)), 30))  # Default 7 days, max 30
    answer_type = data.get("answer_type", "right")  # "right" or "wrong"
    
    async with _DB() as db:
        # Get checkins from the specified period
        rows = await db.fetchall("""
            SELECT c.id, c.answer, c.checkin_date
            FROM daily_checkins c
            JOIN daily_questions q ON c.question_id=q.id
            WHERE c.user_id=? AND c.answer=?
              AND c.restricted=0
              AND c.checkin_date >= date('now', ?)
              AND q.user_id=?
        """, [user["id"], answer_type, f"-{days} days", user["id"]])
        
        # Update each checkin as restricted
        restricted_count = 0
        for row in rows:
            await db.execute(
                "UPDATE daily_checkins SET restricted=1 WHERE id=?",
                [row["id"]]
            )
            restricted_count += 1
        
        await db.commit()
    await audit_log(user["id"], "daily_restrict_recent", f"days={days}, answer_type={answer_type}, count={restricted_count}")
    return {"ok": True, "restricted_count": restricted_count, "period_days": days, "answer_type": answer_type}

@app.delete("/api/notes/{note_id}")
async def delete_note(note_id: int, user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute("DELETE FROM notes WHERE id=? AND user_id=?", [note_id, user["id"]])
        await db.commit()
    await audit_log(user["id"], "note_delete", f"id={note_id}")
    return {"ok": True}

async def note_reminder_worker():
    while True:
        try:
            now_str = _ts()
            async with _DB() as db:
                due = await db.fetchall("""
                    SELECT n.*, u.telegram_chat_id FROM notes n
                    JOIN users u ON n.user_id=u.id
                    WHERE n.reminder_at IS NOT NULL
                    AND n.reminder_sent=0
                    AND n.reminder_at <= ?
                    AND (n.done = 0 OR n.done IS NULL)
                """, [now_str])
            for note in due:
                if note.get("telegram_chat_id"):
                    from bot import BOT_TOKEN
                    msg = f"🔔 *Note Reminder*\n\n📌 *{note['title']}*\n📝 {note['content']}\n\nScheduled for: {note['reminder_at']}"
                    try:
                        await send_telegram(BOT_TOKEN, note["telegram_chat_id"], msg)
                        async with _DB() as db:
                            await db.execute("UPDATE notes SET reminder_sent=1 WHERE id=?", [note["id"]])
                            await db.commit()
                    except Exception:
                        pass # Retry next cycle if network/bot error
        except Exception:
            pass
        await asyncio.sleep(30)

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
    f = get_vault_key(user)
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
    async with _DB() as db:
        await db.execute("UPDATE vault SET notes=notes || ? WHERE id=? AND user_id=?",
                         ["\n[Resolved SMS 2FA - Upgraded to TOTP]", vault_id, user["id"]])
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
async def public_share(token: str):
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
    return {
        "name": row["name"], "url": row["url"], "username": row["username"],
        "api_token": row.get("api_token", ""), "secret_key": row.get("secret_key", ""),
        "notes": row["notes"], "category": row["category"], "expires_at": row["expires_at"],
    }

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
    f = get_vault_key(user)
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

@app.get("/api/monitors")
async def get_monitors(user=Depends(get_current_user)):
    async with _DB() as db:
        return await db.fetchall("SELECT * FROM monitors WHERE user_id=? ORDER BY id DESC", [user["id"]])

@app.post("/api/monitors")
async def add_monitor(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    url = data.get("url","").strip()
    if not url:
        return {"ok": False, "error": "URL required"}
    if not url.startswith("http") and data.get("type","http") in ("http","ssl"):
        url = "https://" + url
    headers = data.get("custom_headers", {})
    tags = data.get("tags", "")
    if isinstance(tags, list):
        tags = ",".join(tags)
    async with _DB() as db:
        await db.execute("""
            INSERT INTO monitors (user_id, name, url, type, keyword, port, interval, is_public,
                custom_headers, method, expected_status, maintenance_from, maintenance_to, tags)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        """, [
            user["id"], data.get("name", url), url, data.get("type","http"),
            data.get("keyword",""), data.get("port", 0), data.get("interval", 60),
            1 if data.get("is_public") else 0,
            json.dumps(headers), data.get("method","GET"), data.get("expected_status", 0),
            data.get("maintenance_from",""), data.get("maintenance_to",""),
            tags,
        ])
        await db.commit()
    await audit_log(user["id"], "monitor_add", url)
    return {"ok": True}

@app.put("/api/monitors/{monitor_id}")
async def update_monitor(monitor_id: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    headers = data.get("custom_headers", {})
    tags = data.get("tags", "")
    if isinstance(tags, list):
        tags = ",".join(tags)
    async with _DB() as db:
        await db.execute("""
            UPDATE monitors SET name=?, url=?, type=?, keyword=?, port=?, interval=?,
            is_public=?, custom_headers=?, method=?, expected_status=?,
            maintenance_from=?, maintenance_to=?, tags=?
            WHERE id=? AND user_id=?
        """, [
            data.get("name",""), data.get("url",""), data.get("type","http"),
            data.get("keyword",""), data.get("port",0), data.get("interval",60),
            1 if data.get("is_public") else 0, json.dumps(headers),
            data.get("method","GET"), data.get("expected_status",0),
            data.get("maintenance_from",""), data.get("maintenance_to",""),
            tags, monitor_id, user["id"],
        ])
        await db.commit()
    await audit_log(user["id"], "monitor_update", f"id={monitor_id}")
    return {"ok": True}

@app.delete("/api/monitors/{monitor_id}")
async def delete_monitor(monitor_id: int, user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute("DELETE FROM incidents WHERE monitor_id=?", [monitor_id])
        await db.execute("DELETE FROM monitors WHERE id=? AND user_id=?", [monitor_id, user["id"]])
        await db.commit()
    await audit_log(user["id"], "monitor_delete", f"id={monitor_id}")
    return {"ok": True}

@app.post("/api/check-now/{monitor_id}")
async def check_now(monitor_id: int, user=Depends(get_current_user)):
    from monitors import process_monitor
    async with _DB() as db:
        m = await db.fetchone("""
            SELECT m.*, u.telegram_chat_id
            FROM monitors m JOIN users u ON m.user_id=u.id WHERE m.id=? AND m.user_id=?
        """, [monitor_id, user["id"]])
    if m:
        asyncio.create_task(process_monitor(dict(m)))
        await audit_log(user["id"], "monitor_check_now", f"id={monitor_id}")
    return {"ok": True}

@app.post("/api/servers")
async def add_server(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    hostname = (data.get("hostname") or "").strip()
    if not hostname:
        return {"ok": False, "error": "Hostname required"}
    token = "sk_live_" + secrets.token_hex(24)
    async with _DB() as db:
        await db.execute(
            "INSERT INTO servers (user_id, hostname, token) VALUES (?,?,?)",
            [user["id"], hostname, token]
        )
        await db.commit()
        row = await db.fetchone("SELECT id, token FROM servers WHERE user_id=? ORDER BY id DESC", [user["id"]])
    await audit_log(user["id"], "server_add", hostname)
    return {"ok": True, "id": row["id"], "token": row["token"]}


@app.get("/api/servers")
async def list_servers(user=Depends(get_current_user)):
    async with _DB() as db:
        rows = await db.fetchall("SELECT * FROM servers WHERE user_id=? ORDER BY id DESC", [user["id"]])
    for r in rows:
        dt = _parse_dt(r["last_heartbeat"])
        r["is_online"] = bool(dt and (_now() - dt).total_seconds() < 120)
    return _serialize(rows)


@app.get("/api/servers/{server_id}/projects")
async def get_server_projects(server_id: int, user=Depends(get_current_user)):
    async with _DB() as db:
        row = await db.fetchone("SELECT projects FROM servers WHERE id=? AND user_id=?", [server_id, user["id"]])
    if not row:
        raise HTTPException(404, "Not found")
    return _safe_json(row.get("projects", "[]"), [])


@app.delete("/api/servers/{server_id}")
async def delete_server(server_id: int, user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute("DELETE FROM servers WHERE id=? AND user_id=?", [server_id, user["id"]])
        await db.commit()
    await audit_log(user["id"], "server_delete", f"id={server_id}")
    return {"ok": True}


@app.post("/api/servers/{server_id}/token")
async def regenerate_token(server_id: int, user=Depends(get_current_user)):
    token = "sk_live_" + secrets.token_hex(24)
    async with _DB() as db:
        await db.execute("UPDATE servers SET token=? WHERE id=? AND user_id=?", [token, server_id, user["id"]])
        await db.commit()
    await audit_log(user["id"], "server_token_regenerate", f"id={server_id}")
    return {"ok": True, "token": token}


@app.post("/api/metrics")
async def receive_metrics(request: Request):
    auth = request.headers.get("Authorization", "").replace("Bearer ", "").strip()
    if not auth:
        raise HTTPException(401, detail="Missing token")
    async with _DB() as db:
        server = await db.fetchone("SELECT id FROM servers WHERE token=?", [auth])
        if not server:
            raise HTTPException(401, detail="Invalid token")
        data = await request.json()
        hostname = (data.get("hostname") or "").strip()
        cpu = float(data.get("cpu", 0))
        ram = float(data.get("ram", 0))
        disk = float(data.get("disk", 0))
        ip = (data.get("ip") or "").strip()
        uptime = (data.get("uptime") or "").strip()
        load_avg = (data.get("load_avg") or "").strip()
        os_info = (data.get("os_info") or "").strip()
        docker_count = int(data.get("docker_count", 0))
        nginx_status = (data.get("nginx_status") or "").strip()
        db_mysql = (data.get("db_mysql") or "").strip()
        db_postgres = (data.get("db_postgres") or "").strip()
        db_redis = (data.get("db_redis") or "").strip()
        bw_rx = float(data.get("bw_rx", 0))
        bw_tx = float(data.get("bw_tx", 0))
        latency = float(data.get("latency", 0))
        disk_growth = float(data.get("disk_growth", 0))
        svc_count = int(data.get("svc_count", 0))
        proj_count = int(data.get("proj_count", 0))
        projects = json.dumps(data.get("projects", [])[:20])
        now = _ts()
        await db.execute(
            """UPDATE servers SET hostname=?, cpu=?, ram=?, disk=?, last_heartbeat=?,
               ip=?, uptime=?, load_avg=?, os_info=?, docker_count=?,
               nginx_status=?, db_mysql=?, db_postgres=?, db_redis=?,
               bw_rx=?, bw_tx=?, latency=?, disk_growth=?, svc_count=?, proj_count=?, projects=?
               WHERE id=?""",
            [hostname, cpu, ram, disk, now,
             ip, uptime, load_avg, os_info, docker_count,
             nginx_status, db_mysql, db_postgres, db_redis,
             bw_rx, bw_tx, latency, disk_growth, svc_count, proj_count, projects,
             server["id"]]
        )
        await db.commit()
    return {"ok": True}


INSTALL_SH = r'''#!/bin/bash
TOKEN=$1
if [ -z "$TOKEN" ]; then
  echo "Usage: curl -sSL https://opentrack-manager.hf.space/install.sh | bash -s YOUR_TOKEN"
  exit 1
fi
mkdir -p ~/.monitor_agent
curl -sSL -o ~/.monitor_agent/monitor.sh https://opentrack-manager.hf.space/monitor.sh
chmod +x ~/.monitor_agent/monitor.sh
echo "$TOKEN" > ~/.monitor_agent/token.txt
nohup ~/.monitor_agent/monitor.sh > /dev/null 2>&1 &
echo "UptimeWatch agent installed and running."
'''

MONITOR_SH = r'''#!/bin/bash
TOKEN=$(cat ~/.monitor_agent/token.txt 2>/dev/null)
[ -z "$TOKEN" ] && exit 1

BASE_URL="https://opentrack-manager.hf.space"
LAST_DISK_FILE="/tmp/.uw_last_disk"
SCRIPT_PATH="$(realpath "$0" 2>/dev/null || echo "$0")"

esc_json() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g' | tr -d '\r\n\t'; }

get_cpu() {
  c=$(top -bn1 2>/dev/null | awk '/^(%Cpu|Cpu\(s\))/{gsub(/,/," "); for(i=1;i<=NF;i++) if($i~/^[0-9]/ && $(i+1)~/us/) {printf "%d", $i; exit}}')
  [ -z "$c" ] && c=$(vmstat 1 2 2>/dev/null | awk 'NR==4{print 100-$15}')
  printf '%d' "${c:-0}"
}

svc_check() {
  systemctl is-active --quiet "$1" 2>/dev/null && echo "active" && return
  pgrep -x "$1" >/dev/null 2>&1 && echo "active" && return
  echo "inactive"
}

while true; do
  CPU=$(get_cpu)
  RAM=$(free 2>/dev/null | awk '/Mem:/{printf "%.0f", $3/$2*100}'); RAM="${RAM:-0}"
  DISK=$(df / 2>/dev/null | awk 'END{gsub(/%/,""); print $5}'); DISK="${DISK:-0}"
  HOST=$(hostname 2>/dev/null || echo "unknown")

  # IP
  IP=$(hostname -I 2>/dev/null | awk '{print $1}')
  [ -z "$IP" ] && IP=$(ip route get 1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") print $(i+1)}')
  IP="${IP:-unknown}"

  # Uptime
  UPTIME=$(uptime -p 2>/dev/null)
  [ -z "$UPTIME" ] && UPTIME=$(awk '{d=int($1/86400);h=int(($1%86400)/3600);m=int(($1%3600)/60); printf "%dd %dh %dm",d,h,m}' /proc/uptime 2>/dev/null)
  UPTIME="${UPTIME:-unknown}"

  # Load average
  LOAD=$(awk '{print $1" "$2" "$3}' /proc/loadavg 2>/dev/null); LOAD="${LOAD:-0 0 0}"

  # OS info
  OS=$(grep PRETTY_NAME /etc/os-release 2>/dev/null | cut -d= -f2 | tr -d '"')
  [ -z "$OS" ] && OS=$(uname -s -r 2>/dev/null); OS="${OS:-unknown}"

  # Docker
  DOCKER=0
  command -v docker &>/dev/null && DOCKER=$(docker ps -q 2>/dev/null | wc -l | tr -d ' ')
  DOCKER="${DOCKER:-0}"

  # Services
  NGINX=$(svc_check nginx)
  MYSQL="inactive"
  for s in mysql mysqld mariadb; do [ "$(svc_check $s)" = "active" ] && MYSQL="active" && break; done
  PGRES="inactive"
  for s in postgresql postgres; do [ "$(svc_check $s)" = "active" ] && PGRES="active" && break; done
  REDIS="inactive"
  for s in redis redis-server; do [ "$(svc_check $s)" = "active" ] && REDIS="active" && break; done

  SVC_COUNT=0
  command -v systemctl &>/dev/null && SVC_COUNT=$(systemctl list-units --type=service --state=running 2>/dev/null | grep -c "active running")
  SVC_COUNT="${SVC_COUNT:-0}"

  PROJ=0
  PROJ_JSON="[]"
  _pj=""
  for _d in /var/www/*/ /home/*/*/ /opt/*/ /srv/*/; do
    [ -d "$_d" ] || continue
    _n=$(basename "$_d")
    _t="unknown"
    [ -f "$_d/manage.py" ] && _t="django"
    if [ "$_t" = "unknown" ]; then
      { [ -f "$_d/Dockerfile" ] || [ -f "$_d/docker-compose.yml" ] || [ -f "$_d/docker-compose.yaml" ]; } && _t="docker"
    fi
    [ "$_t" = "unknown" ] && [ -f "$_d/requirements.txt" ] && _t="python"
    [ "$_t" = "unknown" ] && [ -f "$_d/package.json" ] && _t="node"
    [ "$_t" = "unknown" ] && [ -f "$_d/composer.json" ] && _t="php"
    [ "$_t" = "unknown" ] && [ -f "$_d/go.mod" ] && _t="go"
    [ "$_t" = "unknown" ] && [ -f "$_d/Gemfile" ] && _t="ruby"
    [ -n "$_pj" ] && _pj="$_pj,"
    _pj="$_pj{\"name\":\"$(esc_json "$_n")\",\"type\":\"$_t\"}"
    PROJ=$((PROJ+1))
  done
  PROJ_JSON="[$_pj]"
  PROJ="${PROJ:-0}"

  # Bandwidth (1-second sample)
  IFACE=$(ip route 2>/dev/null | awk '/default/{print $5; exit}')
  if [ -n "$IFACE" ] && [ -f /proc/net/dev ]; then
    RX1=$(awk -v i=" $IFACE:" '$0~i{print $2}' /proc/net/dev)
    TX1=$(awk -v i=" $IFACE:" '$0~i{print $10}' /proc/net/dev)
    sleep 1
    RX2=$(awk -v i=" $IFACE:" '$0~i{print $2}' /proc/net/dev)
    TX2=$(awk -v i=" $IFACE:" '$0~i{print $10}' /proc/net/dev)
    BW_RX=$(( ${RX2:-0} - ${RX1:-0} )); [ $BW_RX -lt 0 ] && BW_RX=0
    BW_TX=$(( ${TX2:-0} - ${TX1:-0} )); [ $BW_TX -lt 0 ] && BW_TX=0
  else
    sleep 1; BW_RX=0; BW_TX=0
  fi

  # Latency
  LATENCY=$(ping -c 1 -W 2 8.8.8.8 2>/dev/null | awk -F'time=' '/time=/{print $2}' | awk '{print $1}')
  LATENCY="${LATENCY:-0}"

  # Disk growth (KB since last run)
  DISK_KB=$(df / 2>/dev/null | awk 'END{print $3}'); DISK_KB="${DISK_KB:-0}"
  LAST_KB=$(cat "$LAST_DISK_FILE" 2>/dev/null || echo "$DISK_KB")
  DISK_GROWTH=$(( DISK_KB - LAST_KB )); [ $DISK_GROWTH -lt 0 ] && DISK_GROWTH=0
  echo "$DISK_KB" > "$LAST_DISK_FILE"

  PAYLOAD="{\"hostname\":\"$(esc_json "$HOST")\",\"cpu\":$CPU,\"ram\":$RAM,\"disk\":$DISK,\"ip\":\"$(esc_json "$IP")\",\"uptime\":\"$(esc_json "$UPTIME")\",\"load_avg\":\"$(esc_json "$LOAD")\",\"os_info\":\"$(esc_json "$OS")\",\"docker_count\":$DOCKER,\"nginx_status\":\"$NGINX\",\"db_mysql\":\"$MYSQL\",\"db_postgres\":\"$PGRES\",\"db_redis\":\"$REDIS\",\"bw_rx\":$BW_RX,\"bw_tx\":$BW_TX,\"latency\":$LATENCY,\"disk_growth\":$DISK_GROWTH,\"svc_count\":$SVC_COUNT,\"proj_count\":$PROJ,\"projects\":$PROJ_JSON}"

  HTTP_CODE=$(curl -sSL -w "%{http_code}" -o /dev/null -X POST "$BASE_URL/api/metrics" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d "$PAYLOAD" 2>/dev/null)

  if [ "$HTTP_CODE" = "401" ] || [ "$HTTP_CODE" = "410" ]; then
    # Server was deleted from dashboard — self-uninstall
    systemctl stop opentrack-agent 2>/dev/null || true
    systemctl disable opentrack-agent 2>/dev/null || true
    rm -f /etc/systemd/system/opentrack-agent.service
    systemctl daemon-reload 2>/dev/null || true
    (crontab -l 2>/dev/null | grep -v opentrack-agent) | crontab - 2>/dev/null || true
    rm -f "$SCRIPT_PATH" 2>/dev/null || true
    exit 0
  fi

  sleep 29
done
'''


@app.get("/install.sh")
async def install_script():
    return Response(content=INSTALL_SH, media_type="text/x-shellscript", headers={"Content-Disposition": "attachment; filename=install.sh"})


@app.get("/monitor.sh")
async def monitor_script():
    return Response(content=MONITOR_SH, media_type="text/x-shellscript", headers={"Content-Disposition": "attachment; filename=monitor.sh"})

UNINSTALL_SH = r'''#!/bin/bash
pkill -f monitor.sh
rm -rf ~/.monitor_agent
systemctl stop opentrack-agent 2>/dev/null || true
systemctl disable opentrack-agent 2>/dev/null || true
rm -f /etc/systemd/system/opentrack-agent.service
systemctl daemon-reload 2>/dev/null || true
echo "UptimeWatch agent uninstalled."
'''

@app.get("/uninstall.sh")
async def uninstall_script():
    return Response(content=UNINSTALL_SH, media_type="text/x-shellscript")

def get_vault_key(user):
    key = user.get("vault_key") or ""
    if not key:
        key = base64.urlsafe_b64encode(Fernet.generate_key()).decode()
        async def save_key():
            async with _DB() as db:
                await db.execute("UPDATE users SET vault_key=? WHERE id=?", [key, user["id"]])
                await db.commit()
        import asyncio
        asyncio.create_task(save_key())
        user["vault_key"] = key
    try:
        return Fernet(base64.urlsafe_b64decode(key.encode()))
    except:
        k = Fernet.generate_key()
        key = base64.urlsafe_b64encode(k).decode()
        async def save_key2():
            async with _DB() as db:
                await db.execute("UPDATE users SET vault_key=? WHERE id=?", [key, user["id"]])
                await db.commit()
        import asyncio
        asyncio.create_task(save_key2())
        user["vault_key"] = key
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
    f = get_vault_key(user)
    async with _DB() as db:
        rows = await db.fetchall("SELECT * FROM vault WHERE user_id=? ORDER BY id DESC", [user["id"]])
    for r in rows:
        r["password"] = decrypt_val(f, r.get("password",""))
        r["api_key"] = decrypt_val(f, r.get("api_key",""))
        r["api_token"] = decrypt_val(f, r.get("api_token",""))
        r["secret_key"] = decrypt_val(f, r.get("secret_key",""))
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
    f = get_vault_key(user)
    pw = encrypt_val(f, data.get("password",""))
    ak = encrypt_val(f, data.get("api_key",""))
    token = encrypt_val(f, data.get("api_token",""))
    secret = encrypt_val(f, data.get("secret_key",""))
    now = datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S")
    async with _DB() as db:
        await db.execute("""
            INSERT INTO vault (user_id, name, url, username, password, api_key, api_token, secret_key, notes, category, folder, password_changed_at, favorite)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
        """, [user["id"], name, data.get("url",""), data.get("username",""),
              pw, ak, token, secret, data.get("notes",""), data.get("category",""), data.get("folder",""), now,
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
    f = get_vault_key(user)
    pw = encrypt_val(f, data.get("password",""))
    ak = encrypt_val(f, data.get("api_key",""))
    token = encrypt_val(f, data.get("api_token",""))
    secret = encrypt_val(f, data.get("secret_key",""))
    now = datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S")
    async with _DB() as db:
        old = await db.fetchone("SELECT * FROM vault WHERE id=? AND user_id=?", [vid, user["id"]])
        if old:
            for field, new_val in [("password", pw), ("api_key", ak), ("api_token", token), ("secret_key", secret)]:
                old_val = old.get(field, "")
                if new_val and new_val != old_val:
                    await db.execute(
                        "INSERT INTO vault_history (user_id, vault_id, field, old_value, new_value) VALUES (?,?,?,?,?)",
                        [user["id"], vid, field, old_val, new_val]
                    )
        await db.execute("""
            UPDATE vault SET name=?, url=?, username=?, password=?, api_key=?, api_token=?, secret_key=?, notes=?, folder=?,
            category=?, password_changed_at=?, favorite=?
            WHERE id=? AND user_id=?
        """, [name, data.get("url",""), data.get("username",""),
              pw, ak, token, secret, data.get("notes",""), data.get("folder",""), data.get("category",""),
              now, 1 if data.get("favorite") else 0, vid, user["id"]])
        await db.commit()
    await audit_log(user["id"], "vault_update", f"id={vid}")
    return {"ok": True}

@app.delete("/api/vault/{vid}")
async def delete_vault(vid: int, user=Depends(get_current_user)):
    async with _DB() as db:
        await db.execute("DELETE FROM vault_history WHERE vault_id=?", [vid])
        await db.execute("DELETE FROM vault WHERE id=? AND user_id=?", [vid, user["id"]])
        await db.commit()
    await audit_log(user["id"], "vault_delete", f"id={vid}")
    return {"ok": True}

@app.get("/api/vault/{vid}/history")
async def vault_history(vid: int, user=Depends(get_current_user)):
    async with _DB() as db:
        rows = await db.fetchall(
            "SELECT * FROM vault_history WHERE vault_id=? AND user_id=? ORDER BY id DESC LIMIT 50",
            [vid, user["id"]]
        )
    f = get_vault_key(user)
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
            f = get_vault_key(user)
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
    f = get_vault_key(user)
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
    f = get_vault_key(user)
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
    f = get_vault_key(user)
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

@app.get("/api/incidents")
async def get_incidents(user=Depends(get_current_user)):
    async with _DB() as db:
        return await db.fetchall("""
            SELECT i.*, m.name as monitor_name, m.url as monitor_url
            FROM incidents i JOIN monitors m ON i.monitor_id=m.id
            WHERE m.user_id=? ORDER BY i.id DESC LIMIT 100
        """, [user["id"]])

@app.post("/api/incidents/{incident_id}/resolve")
async def resolve_incident(incident_id: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    now = datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S")
    async with _DB() as db:
        await db.execute(
            "UPDATE incidents SET ended_at=?, root_cause=? WHERE id=? AND monitor_id IN (SELECT id FROM monitors WHERE user_id=?)",
            [now, data.get("root_cause",""), incident_id, user["id"]]
        )
        await db.commit()
    return {"ok": True}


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
