from fastapi import FastAPI, Request, Depends, HTTPException, Response
from fastapi.staticfiles import StaticFiles
from fastapi.responses import RedirectResponse, FileResponse
from fastapi.responses import JSONResponse
import asyncio, os, aiosqlite, json, base64, secrets, string, hashlib, httpx, uuid, re
from pathlib import Path
from datetime import datetime, UTC, timedelta
from cryptography.fernet import Fernet
from database import init_db
from auth import SECRET, hash_password, verify_password, create_token, create_pin_unlock, verify_pin_unlock, get_current_user, get_current_user_raw
from monitors import monitor_worker, send_telegram
from captcha import generate as gen_captcha
import pyotp, qrcode, io
from urllib.parse import quote

os.makedirs("static", exist_ok=True)

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIST = Path(os.getenv("FRONTEND_DIST", BASE_DIR / "Design System Overview" / "dist"))
FRONTEND_INDEX = FRONTEND_DIST / "index.html"
FRONTEND_ASSETS = FRONTEND_DIST / "assets"

app = FastAPI(title="Design System Overview")
app.mount("/static", StaticFiles(directory="static"), name="static")
DB = "uptime.db"

if FRONTEND_ASSETS.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_ASSETS)), name="frontend-assets")

@app.on_event("startup")
async def startup():
    await init_db()
    asyncio.create_task(monitor_worker())
    from bot import poll_bot
    asyncio.create_task(poll_bot())
    asyncio.create_task(note_reminder_worker())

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
        async with aiosqlite.connect(DB) as db:
            await db.execute(
                "INSERT INTO audit_log (user_id, action, detail) VALUES (?,?,?)",
                (user_id, action, detail[:500])
            )
            await db.commit()
    except:
        pass

async def get_user_by_id(user_id: int):
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM users WHERE id=?", (user_id,)) as cur:
            row = await cur.fetchone()
    return dict(row) if row else None

def _safe_json(obj, fallback=None):
    try:
        return json.loads(obj or "[]")
    except:
        return fallback if fallback is not None else []

def _parse_dt(value):
    if not value:
        return None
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

def _frontend_response():
    if not FRONTEND_INDEX.exists():
        raise HTTPException(status_code=500, detail="Frontend build not found")
    return FileResponse(str(FRONTEND_INDEX))

# ── CAPTCHA ──────────────────────────────────────────
@app.get("/api/captcha")
async def captcha():
    return gen_captcha()

# ── Home / Landing ───────────────────────────────────
@app.get("/")
async def home():
    return _frontend_response()

# ── Auth Routes ──────────────────────────────────────
@app.get("/login")
async def login_page():
    return _frontend_response()

@app.get("/register")
async def register_page():
    return _frontend_response()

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
        async with aiosqlite.connect(DB) as db:
            await db.execute(
                "INSERT INTO users (username, email, password) VALUES (?,?,?)",
                (username, email, hash_password(password))
            )
            await db.commit()
        async with aiosqlite.connect(DB) as db:
            db.row_factory = aiosqlite.Row
            async with db.execute("SELECT id FROM users WHERE username=?", (username,)) as cur:
                user = await cur.fetchone()
        if user:
            await audit_log(user["id"], "register", f"account created: {username}")
        return {"ok": True}
    except Exception as e:
        err = str(e)
        if "UNIQUE" in err:
            return {"ok": False, "error": "Username or email already exists"}
        return {"ok": False, "error": "Registration failed, try again"}

@app.post("/api/login")
async def login(request: Request):
    data = await request.json()
    username = data.get("username", "").strip()
    password = data.get("password", "").strip()
    honeypot = data.get("honeypot") or ""
    if honeypot:
        return {"ok": False, "error": "Request blocked"}
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM users WHERE username=? OR email=?", (username, username)) as cur:
            user = await cur.fetchone()
    if not user or not verify_password(password, user["password"]):
        return {"ok": False, "error": "Invalid credentials"}
    token = create_token(user["id"], user["username"])
    resp = Response(content='{"ok":true}', media_type="application/json")
    resp.set_cookie("token", token, httponly=True, max_age=604800)
    await audit_log(user["id"], "login", f"username={username}")
    return resp

@app.get("/logout")
async def logout(request: Request):
    response = RedirectResponse("/")
    response.delete_cookie("token")
    token = request.cookies.get("token")
    # Best effort audit if a valid token was present.
    try:
        from jose import jwt
        payload = jwt.decode(token or "", SECRET, algorithms=["HS256"])
        await audit_log(int(payload.get("sub")), "logout", "")
    except:
        pass
    return response

# ── Dashboard ────────────────────────────────────────
@app.get("/dashboard")
async def dashboard():
    return _frontend_response()

@app.get("/status/{username}")
async def status_page(username: str):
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

@app.get("/api/status/{username}")
async def public_status(username: str):
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT id FROM users WHERE username=?", (username,)) as cur:
            u = await cur.fetchone()
        if not u:
            raise HTTPException(404)
        async with db.execute(
            "SELECT * FROM monitors WHERE user_id=? AND is_public=1", (u["id"],)
        ) as cur:
            monitors = [dict(r) for r in await cur.fetchall()]
    return {"username": username, "monitors": monitors}

@app.get("/api/security/summary")
async def security_summary(user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM monitors WHERE user_id=?", (user["id"],)) as cur:
            monitors = [dict(r) for r in await cur.fetchall()]
        async with db.execute("SELECT * FROM vault WHERE user_id=?", (user["id"],)) as cur:
            vault = [dict(r) for r in await cur.fetchall()]
        async with db.execute("SELECT * FROM authenticator WHERE user_id=?", (user["id"],)) as cur:
            auths = [dict(r) for r in await cur.fetchall()]
    for v in vault:
        # Decrypting for analytics is handled via the same vault key helper.
        pass
    # Use existing API shape: vault values are decrypted by /api/vault, so fetch those instead.
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM vault WHERE user_id=?", (user["id"],)) as cur:
            rows = [dict(r) for r in await cur.fetchall()]
    f = get_vault_key(user)
    for r in rows:
        r["password"] = decrypt_val(f, r.get("password",""))
        r["api_key"] = decrypt_val(f, r.get("api_key",""))
    score = calc_security_score(user, monitors, rows, auths)
    weak = sum(1 for r in rows if r.get("password") and len(r["password"]) < 8)
    old = sum(1 for r in rows if _parse_dt(r.get("password_changed_at")) and (_now() - _parse_dt(r.get("password_changed_at"))).days >= 180)
    dup = len(rows) - len({r.get("password") for r in rows if r.get("password")}) if rows else 0
    no_2fa = sum(1 for r in rows if r.get("password") and not any(a.get("name","").lower() == (r.get("name") or "").lower() for a in auths))
    return {
        "score": score,
        "label": security_label(score),
        "monitors": len(monitors),
        "down_monitors": sum(1 for m in monitors if m.get("status") == "down"),
        "vault_entries": len(rows),
        "weak_passwords": weak,
        "old_passwords": old,
        "duplicate_passwords": dup,
        "missing_2fa": no_2fa,
        "authenticator_accounts": len(auths),
    }

@app.get("/api/monitors")
async def api_monitors(user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM monitors WHERE user_id=? ORDER BY id DESC", (user["id"],)) as cur:
            rows = [dict(r) for r in await cur.fetchall()]
    return rows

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
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT action, detail, created_at FROM audit_log WHERE user_id=? ORDER BY id DESC LIMIT 100",
            (user["id"],)
        ) as cur:
            audits = [dict(r) for r in await cur.fetchall()]
        async with db.execute(
            """SELECT 'incident' AS action,
                      COALESCE(m.name, m.url, 'Monitor') || ' incident' AS detail,
                      COALESCE(i.ended_at, i.started_at) AS created_at
               FROM incidents i JOIN monitors m ON i.monitor_id=m.id
               WHERE m.user_id=?
               ORDER BY i.id DESC LIMIT 100""",
            (user["id"],)
        ) as cur:
            incidents = [dict(r) for r in await cur.fetchall()]
    items = audits + incidents
    items.sort(key=lambda x: x.get("created_at") or "", reverse=True)
    return items[:100]

@app.get("/api/security/health")
async def health_score(user=Depends(get_current_user)):
    summary = await security_summary(user)
    await audit_log(user["id"], "health_score", f"score={summary['score']}")
    return summary

@app.get("/api/ai/security-summary")
async def ai_security_summary(user=Depends(get_current_user)):
    summary = await security_summary(user)
    prompt = (
        f"Security score: {summary['score']}/100. "
        f"Down monitors: {summary['down_monitors']}. "
        f"Weak passwords: {summary['weak_passwords']}. "
        f"Old passwords: {summary['old_passwords']}. "
        f"Missing 2FA: {summary['missing_2fa']}."
    )
    provider = os.getenv("GLM_API_URL", "").strip()
    api_key = os.getenv("GLM_API_KEY", "").strip()
    if provider:
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                r = await client.post(provider, json={"prompt": prompt, "user_id": user["id"]}, headers={"Authorization": f"Bearer {api_key}"} if api_key else None)
                if r.status_code < 400:
                    data = r.json()
                    return {"ok": True, "summary": summary, "analysis": data}
        except:
            pass
    analysis = {
        "headline": "Rule-based security review",
        "summary": "The app is using local heuristics because no AI provider is configured.",
        "recommendations": [
            "Enable 2FA for every important account",
            "Rotate weak or old passwords",
            "Keep monitors and alert channels healthy",
        ],
    }
    return {"ok": True, "summary": summary, "analysis": analysis}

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
    async with aiosqlite.connect(DB) as db:
        await db.execute(
            "UPDATE users SET master_pin_hash=?, master_pin_salt=?, pin_enabled=1, pin_timeout_minutes=? WHERE id=?",
            (pin_hash, salt, int(data.get("timeout", 5)) or 5, user["id"])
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
    async with aiosqlite.connect(DB) as db:
        await db.execute("DELETE FROM backup_codes WHERE user_id=?", (user["id"],))
        for code in codes:
            code_hash = hashlib.sha256(code.encode()).hexdigest()
            await db.execute("INSERT INTO backup_codes (user_id, code_hash) VALUES (?,?)", (user["id"], code_hash))
        await db.commit()
    await audit_log(user["id"], "backup_codes_generate", "8 codes generated")
    return {"ok": True, "codes": codes}

@app.post("/api/security/backup-codes/verify")
async def verify_backup_code(request: Request, user=Depends(get_current_user_raw)):
    data = await request.json()
    code = (data.get("code") or "").strip().upper()
    code_hash = hashlib.sha256(code.encode()).hexdigest()
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT id FROM backup_codes WHERE user_id=? AND code_hash=? AND used_at IS NULL",
            (user["id"], code_hash)
        ) as cur:
            row = await cur.fetchone()
        if not row:
            return {"ok": False, "error": "Invalid backup code"}
        await db.execute("UPDATE backup_codes SET used_at=? WHERE id=?", (_ts(), row["id"]))
        await db.commit()
    unlock = create_pin_unlock(user["id"], int(user.get("pin_timeout_minutes") or 5))
    resp = JSONResponse({"ok": True})
    resp.set_cookie("pin_unlock", unlock, httponly=True, max_age=int(user.get("pin_timeout_minutes") or 5) * 60)
    await audit_log(user["id"], "backup_code_use", "")
    return resp

@app.get("/api/security/export")
async def export_backup(user=Depends(get_current_user)):
    f = get_vault_key(user)
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM vault WHERE user_id=?", (user["id"],)) as cur:
            vault = [dict(r) for r in await cur.fetchall()]
        async with db.execute("SELECT * FROM authenticator WHERE user_id=?", (user["id"],)) as cur:
            auths = [dict(r) for r in await cur.fetchall()]
    for v in vault:
        v["password"] = decrypt_val(f, v.get("password",""))
        v["api_key"] = decrypt_val(f, v.get("api_key",""))
    payload = {
        "version": 1,
        "exported_at": _ts(),
        "vault": vault,
        "authenticator": auths,
    }
    await audit_log(user["id"], "export", "security export generated")
    return JSONResponse(payload)

@app.get("/api/backup/db")
async def download_db(user=Depends(get_current_user)):
    await audit_log(user["id"], "db_backup_download", "uptime.db")
    return FileResponse(DB, filename="uptime.db", media_type="application/x-sqlite3")

@app.post("/api/security/import")
async def import_backup(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    f = get_vault_key(user)
    vault = data.get("vault", [])
    auths = data.get("authenticator", [])
    async with aiosqlite.connect(DB) as db:
        for item in vault:
            name = (item.get("name") or "").strip()
            if not name:
                continue
            pw = encrypt_val(f, item.get("password",""))
            ak = encrypt_val(f, item.get("api_key",""))
            await db.execute(
                "INSERT INTO vault (user_id, name, url, username, password, api_key, notes, category, password_changed_at, favorite) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (user["id"], name, item.get("url",""), item.get("username",""), pw, ak, item.get("notes",""), item.get("category",""), item.get("password_changed_at",""), 1 if item.get("favorite") else 0)
            )
        for item in auths:
            name = (item.get("name") or "").strip()
            secret = (item.get("secret") or "").strip()
            if not name or not secret:
                continue
            await db.execute(
                "INSERT INTO authenticator (user_id, name, issuer, secret, algorithm, digits, period, category, favorite) VALUES (?,?,?,?,?,?,?,?,?)",
                (user["id"], name, item.get("issuer",""), secret, item.get("algorithm","SHA1"), item.get("digits",6), item.get("period",30), item.get("category",""), 1 if item.get("favorite") else 0)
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

@app.post("/api/vault/{vid}/share")
async def create_share_link(vid: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    hours = max(1, min(int(data.get("hours", 24)), 168))
    token = secrets.token_urlsafe(24)
    expires = _now() + timedelta(hours=hours)
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT id FROM vault WHERE id=? AND user_id=?", (vid, user["id"])) as cur:
            row = await cur.fetchone()
        if not row:
            return {"ok": False, "error": "Not found"}
        await db.execute(
            "INSERT INTO share_links (user_id, vault_id, token, expires_at) VALUES (?,?,?,?)",
            (user["id"], vid, token, _ts(expires))
        )
        await db.commit()
    await audit_log(user["id"], "share_create", f"vault_id={vid} hours={hours}")
    return {"ok": True, "url": f"/share/{token}", "expires_at": _ts(expires)}

@app.get("/share/{token}")
async def public_share(token: str):
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("""
            SELECT s.*, v.name, v.url, v.username, v.password, v.api_key, v.notes, v.category
            FROM share_links s JOIN vault v ON s.vault_id=v.id
            WHERE s.token=?
        """, (token,)) as cur:
            row = await cur.fetchone()
        if not row:
            raise HTTPException(404)
        expires = _parse_dt(row["expires_at"])
        if expires and expires < _now():
            raise HTTPException(410)
    return {
        "name": row["name"],
        "url": row["url"],
        "username": row["username"],
        "notes": row["notes"],
        "category": row["category"],
        "expires_at": row["expires_at"],
    }

@app.post("/api/emergency/request")
async def request_emergency_access(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    trusted = (data.get("trusted_contact") or "").strip()
    note = (data.get("note") or "").strip()
    async with aiosqlite.connect(DB) as db:
        await db.execute(
            "INSERT INTO emergency_requests (user_id, trusted_contact, note) VALUES (?,?,?)",
            (user["id"], trusted, note)
        )
        await db.commit()
    await audit_log(user["id"], "emergency_request", trusted)
    return {"ok": True}

@app.get("/api/emergency")
async def list_emergency_requests(user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM emergency_requests WHERE user_id=? ORDER BY id DESC", (user["id"],)) as cur:
            rows = [dict(r) for r in await cur.fetchall()]
    return rows

@app.post("/api/emergency/{rid}/approve")
async def approve_emergency(rid: int, user=Depends(get_current_user)):
    available = _now() + timedelta(hours=24)
    async with aiosqlite.connect(DB) as db:
        await db.execute(
            "UPDATE emergency_requests SET status='approved', approved_at=?, available_at=? WHERE id=? AND user_id=?",
            (_ts(), _ts(available), rid, user["id"])
        )
        await db.commit()
    await audit_log(user["id"], "emergency_approve", f"id={rid}")
    return {"ok": True, "available_at": _ts(available)}

@app.post("/api/emergency/{rid}/redeem")
async def redeem_emergency(rid: int, user=Depends(get_current_user_raw)):
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM emergency_requests WHERE id=? AND user_id=?", (rid, user["id"])) as cur:
            row = await cur.fetchone()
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

# ── Bot Info API ──────────────────────────────────────
@app.get("/api/bot-info")
async def bot_info():
    from bot import get_bot_username, BOT_TOKEN
    if not BOT_TOKEN:
        return {"username": None, "enabled": False}
    uname = await get_bot_username()
    return {"username": uname, "enabled": True}

# ── Settings API ──────────────────────────────────────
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
    new_ci = data.get("telegram_chat_id", user.get("telegram_chat_id","")) or user.get("telegram_chat_id","")
    async with aiosqlite.connect(DB) as db:
        await db.execute("""
            UPDATE users SET telegram_chat_id=? WHERE id=?
        """, (new_ci, user["id"]))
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

# ── Notes API ──────────────────────────────────────────
@app.get("/api/notes")
async def get_notes(user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT * FROM notes WHERE user_id=? ORDER BY reminder_at ASC, id DESC",
            (user["id"],)
        ) as cur:
            rows = [dict(r) for r in await cur.fetchall()]
    return rows

@app.post("/api/notes")
async def create_note(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    title = (data.get("title") or "").strip()
    content = (data.get("content") or "").strip()
    reminder_at = (data.get("reminder_at") or "").strip()
    if not title:
        return {"ok": False, "error": "Title required"}
    async with aiosqlite.connect(DB) as db:
        await db.execute(
            "INSERT INTO notes (user_id, title, content, reminder_at) VALUES (?,?,?,?)",
            (user["id"], title, content, reminder_at or None)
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
    async with aiosqlite.connect(DB) as db:
        await db.execute(
            "UPDATE notes SET title=?, content=?, reminder_at=?, updated_at=?, reminder_sent=0 WHERE id=? AND user_id=?",
            (title, content, reminder_at or None, now, note_id, user["id"])
        )
        await db.commit()
    await audit_log(user["id"], "note_update", title)
    return {"ok": True}

@app.delete("/api/notes/{note_id}")
async def delete_note(note_id: int, user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        await db.execute("DELETE FROM notes WHERE id=? AND user_id=?", (note_id, user["id"]))
        await db.commit()
    await audit_log(user["id"], "note_delete", f"id={note_id}")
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

async def note_reminder_worker():
    while True:
        try:
            async with aiosqlite.connect(DB) as db:
                db.row_factory = aiosqlite.Row
                async with db.execute("""
                    SELECT n.*, u.telegram_chat_id FROM notes n
                    JOIN users u ON n.user_id=u.id
                    WHERE n.reminder_at IS NOT NULL
                    AND n.reminder_sent=0
                    AND n.reminder_at <= ?
                """, (_ts(),)) as cur:
                    due = [dict(r) for r in await cur.fetchall()]
            for note in due:
                if note.get("telegram_chat_id"):
                    from bot import BOT_TOKEN
                    msg = f"📝 *Note Reminder*\n\n*{note['title']}*\n{note['content']}"
                    await send_telegram(BOT_TOKEN, note["telegram_chat_id"], msg)
                async with aiosqlite.connect(DB) as db:
                    await db.execute("UPDATE notes SET reminder_sent=1 WHERE id=?", (note["id"],))
                    await db.commit()
        except:
            pass
        await asyncio.sleep(30)

# ── Incidents API ────────────────────────────────────
@app.get("/api/incidents")
async def get_incidents(user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("""
            SELECT i.*, m.name as monitor_name, m.url as monitor_url
            FROM incidents i JOIN monitors m ON i.monitor_id=m.id
            WHERE m.user_id=? ORDER BY i.id DESC LIMIT 100
        """, (user["id"],)) as cur:
            rows = [dict(r) for r in await cur.fetchall()]
    return rows

@app.post("/api/incidents/{incident_id}/resolve")
async def resolve_incident(incident_id: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    now = datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S")
    async with aiosqlite.connect(DB) as db:
        await db.execute(
            "UPDATE incidents SET ended_at=?, root_cause=? WHERE id=? AND monitor_id IN (SELECT id FROM monitors WHERE user_id=?)",
            (now, data.get("root_cause",""), incident_id, user["id"])
        )
        await db.commit()
    return {"ok": True}

# ── Monitors API ──────────────────────────────────────
@app.get("/api/monitors")
async def get_monitors(user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT * FROM monitors WHERE user_id=? ORDER BY id DESC", (user["id"],)
        ) as cur:
            rows = [dict(r) for r in await cur.fetchall()]
    return rows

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
    async with aiosqlite.connect(DB) as db:
        await db.execute("""
            INSERT INTO monitors (user_id, name, url, type, keyword, port, interval, is_public,
                custom_headers, method, expected_status, maintenance_from, maintenance_to, tags)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        """, (
            user["id"], data.get("name", url), url, data.get("type","http"),
            data.get("keyword",""), data.get("port", 0), data.get("interval", 60),
            1 if data.get("is_public") else 0,
            json.dumps(headers), data.get("method","GET"), data.get("expected_status", 0),
            data.get("maintenance_from",""), data.get("maintenance_to",""),
            tags,
        ))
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
    async with aiosqlite.connect(DB) as db:
        await db.execute("""
            UPDATE monitors SET name=?, url=?, type=?, keyword=?, port=?, interval=?,
            is_public=?, custom_headers=?, method=?, expected_status=?,
            maintenance_from=?, maintenance_to=?, tags=?
            WHERE id=? AND user_id=?
        """, (
            data.get("name",""), data.get("url",""), data.get("type","http"),
            data.get("keyword",""), data.get("port",0), data.get("interval",60),
            1 if data.get("is_public") else 0, json.dumps(headers),
            data.get("method","GET"), data.get("expected_status",0),
            data.get("maintenance_from",""), data.get("maintenance_to",""),
            tags, monitor_id, user["id"],
        ))
        await db.commit()
    await audit_log(user["id"], "monitor_update", f"id={monitor_id}")
    return {"ok": True}

@app.delete("/api/monitors/{monitor_id}")
async def delete_monitor(monitor_id: int, user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        await db.execute("DELETE FROM monitors WHERE id=? AND user_id=?", (monitor_id, user["id"]))
        await db.commit()
    await audit_log(user["id"], "monitor_delete", f"id={monitor_id}")
    return {"ok": True}

@app.post("/api/check-now/{monitor_id}")
async def check_now(monitor_id: int, user=Depends(get_current_user)):
    from monitors import process_monitor
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("""
            SELECT m.*, u.telegram_chat_id
            FROM monitors m JOIN users u ON m.user_id=u.id WHERE m.id=? AND m.user_id=?
        """, (monitor_id, user["id"])) as cur:
            m = await cur.fetchone()
    if m:
        asyncio.create_task(process_monitor(dict(m)))
        await audit_log(user["id"], "monitor_check_now", f"id={monitor_id}")
    return {"ok": True}

# ── Vault Helpers ──────────────────────────────────────
def get_vault_key(user):
    key = user.get("vault_key") or ""
    if not key:
        key = base64.urlsafe_b64encode(Fernet.generate_key()).decode()
        async def save_key():
            async with aiosqlite.connect(DB) as db:
                await db.execute("UPDATE users SET vault_key=? WHERE id=?", (key, user["id"]))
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
            async with aiosqlite.connect(DB) as db:
                await db.execute("UPDATE users SET vault_key=? WHERE id=?", (key, user["id"]))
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

# ── Vault API ──────────────────────────────────────────
@app.get("/api/vault")
async def get_vault(user=Depends(get_current_user)):
    f = get_vault_key(user)
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT * FROM vault WHERE user_id=? ORDER BY id DESC", (user["id"],)
        ) as cur:
            rows = [dict(r) for r in await cur.fetchall()]
    for r in rows:
        r["password"] = decrypt_val(f, r.get("password",""))
        r["api_key"] = decrypt_val(f, r.get("api_key",""))
    return rows

@app.post("/api/vault")
async def add_vault(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    name = (data.get("name") or "").strip()
    if not name:
        return {"ok": False, "error": "Name required"}
    f = get_vault_key(user)
    pw = encrypt_val(f, data.get("password",""))
    ak = encrypt_val(f, data.get("api_key",""))
    now = datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S")
    async with aiosqlite.connect(DB) as db:
        await db.execute("""
            INSERT INTO vault (user_id, name, url, username, password, api_key, notes, category, password_changed_at, favorite)
            VALUES (?,?,?,?,?,?,?,?,?,?)
        """, (user["id"], name, data.get("url",""), data.get("username",""),
              pw, ak, data.get("notes",""), data.get("category",""), now,
              1 if data.get("favorite") else 0))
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
    now = datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S")
    async with aiosqlite.connect(DB) as db:
        await db.execute("""
            UPDATE vault SET name=?, url=?, username=?, password=?, api_key=?, notes=?,
            category=?, password_changed_at=?, favorite=?
            WHERE id=? AND user_id=?
        """, (name, data.get("url",""), data.get("username",""),
              pw, ak, data.get("notes",""), data.get("category",""),
              now, 1 if data.get("favorite") else 0, vid, user["id"]))
        await db.commit()
    await audit_log(user["id"], "vault_update", f"id={vid}")
    return {"ok": True}

@app.delete("/api/vault/{vid}")
async def delete_vault(vid: int, user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        await db.execute("DELETE FROM vault WHERE id=? AND user_id=?", (vid, user["id"]))
        await db.commit()
    await audit_log(user["id"], "vault_delete", f"id={vid}")
    return {"ok": True}

# ── Authenticator API ──────────────────────────────────
@app.get("/api/authenticator")
async def get_authenticator(user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT * FROM authenticator WHERE user_id=? ORDER BY favorite DESC, name ASC", (user["id"],)
        ) as cur:
            rows = [dict(r) for r in await cur.fetchall()]
    now = int(datetime.now(UTC).timestamp())
    for r in rows:
        try:
            totp = pyotp.TOTP(r["secret"], interval=r["period"])
            r["current_code"] = totp.at(now)
            r["remaining"] = r["period"] - (now % r["period"])
        except:
            r["current_code"] = "—"
            r["remaining"] = 0
    return rows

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
    async with aiosqlite.connect(DB) as db:
        await db.execute("""
            INSERT INTO authenticator (user_id, name, issuer, secret, algorithm, digits, period, category, favorite)
            VALUES (?,?,?,?,?,?,?,?,?)
        """, (user["id"], name, data.get("issuer",""), secret,
              data.get("algorithm","SHA1"), data.get("digits",6),
              data.get("period",30), data.get("category",""), 1 if data.get("favorite") else 0))
        await db.commit()
    await audit_log(user["id"], "auth_add", name)
    return {"ok": True}

@app.put("/api/authenticator/{aid}")
async def update_authenticator(aid: int, request: Request, user=Depends(get_current_user)):
    data = await request.json()
    name = (data.get("name") or "").strip()
    if not name:
        return {"ok": False, "error": "Name required"}
    async with aiosqlite.connect(DB) as db:
        await db.execute("""
            UPDATE authenticator SET name=?, issuer=?, category=?, favorite=?
            WHERE id=? AND user_id=?
        """, (name, data.get("issuer",""), data.get("category",""),
              1 if data.get("favorite") else 0, aid, user["id"]))
        await db.commit()
    await audit_log(user["id"], "auth_update", f"id={aid}")
    return {"ok": True}

@app.post("/api/authenticator/{aid}/toggle-favorite")
async def toggle_favorite(aid: int, user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT favorite FROM authenticator WHERE id=? AND user_id=?", (aid, user["id"])) as cur:
            r = await cur.fetchone()
        if not r:
            return {"ok": False, "error": "Not found"}
        new_fav = 0 if r["favorite"] else 1
        await db.execute("UPDATE authenticator SET favorite=? WHERE id=? AND user_id=?", (new_fav, aid, user["id"]))
        await db.commit()
    await audit_log(user["id"], "auth_favorite", f"id={aid} favorite={new_fav}")
    return {"ok": True, "favorite": new_fav}

@app.delete("/api/authenticator/{aid}")
async def delete_authenticator(aid: int, user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        await db.execute("DELETE FROM authenticator WHERE id=? AND user_id=?", (aid, user["id"]))
        await db.commit()
    await audit_log(user["id"], "auth_delete", f"id={aid}")
    return {"ok": True}

@app.get("/api/authenticator/generate-qr")
async def generate_qr(secret: str = "", name: str = "", issuer: str = ""):
    if not secret or not name:
        return {"ok": False, "error": "Secret and name required"}
    uri = pyotp.totp.TOTP(secret).provisioning_uri(name=name, issuer_name=issuer or name)
    return {"uri": uri, "otpauth": uri}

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

# ── Password Generator API ─────────────────────────────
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

# ── Password Strength API ──────────────────────────────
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

# ── Breach Check API ───────────────────────────────────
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

