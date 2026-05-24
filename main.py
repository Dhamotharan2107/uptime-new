from fastapi import FastAPI, Request, Depends, HTTPException, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi.responses import RedirectResponse
import asyncio, os, aiosqlite, json, base64
from datetime import datetime, UTC
from cryptography.fernet import Fernet
from database import init_db
from auth import hash_password, verify_password, create_token, get_current_user
from monitors import monitor_worker, send_telegram, send_slack, send_discord, send_webhook, send_email_sync
from captcha import generate as gen_captcha, verify as verify_captcha

os.makedirs("static", exist_ok=True)
os.makedirs("templates", exist_ok=True)

app = FastAPI()
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")
DB = "uptime.db"

@app.on_event("startup")
async def startup():
    await init_db()
    asyncio.create_task(monitor_worker())
    from bot import poll_bot
    asyncio.create_task(poll_bot())

# ── CAPTCHA ──────────────────────────────────────────
@app.get("/api/captcha")
async def captcha():
    return gen_captcha()

# ── Home / Landing ───────────────────────────────────
@app.get("/")
async def home(request: Request):
    token = request.cookies.get("token")
    if token:
        return RedirectResponse("/dashboard")
    return templates.TemplateResponse(request, "landing.html")

# ── Auth Routes ──────────────────────────────────────
@app.get("/login")
async def login_page(request: Request):
    return templates.TemplateResponse(request, "login.html")

@app.get("/register")
async def register_page(request: Request):
    return templates.TemplateResponse(request, "register.html")

@app.post("/api/register")
async def register(request: Request):
    data = await request.json()
    username = (data.get("username") or "").strip()
    email = (data.get("email") or "").strip()
    password = (data.get("password") or "").strip()
    captcha_token = data.get("captcha_token") or ""
    honeypot = data.get("honeypot") or ""
    if not username or not email or not password:
        return {"ok": False, "error": "All fields required"}
    if honeypot:
        return {"ok": False, "error": "Request blocked"}
    if not verify_captcha(captcha_token, ""):
        return {"ok": False, "error": "Please try again"}
    try:
        async with aiosqlite.connect(DB) as db:
            await db.execute(
                "INSERT INTO users (username, email, password) VALUES (?,?,?)",
                (username, email, hash_password(password))
            )
            await db.commit()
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
    captcha_token = data.get("captcha_token", "")
    honeypot = data.get("honeypot") or ""
    if honeypot:
        return {"ok": False, "error": "Request blocked"}
    if not verify_captcha(captcha_token, ""):
        return {"ok": False, "error": "Please try again"}
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM users WHERE username=?", (username,)) as cur:
            user = await cur.fetchone()
    if not user or not verify_password(password, user["password"]):
        return {"ok": False, "error": "Invalid credentials"}
    token = create_token(user["id"], user["username"])
    resp = Response(content='{"ok":true}', media_type="application/json")
    resp.set_cookie("token", token, httponly=True, max_age=604800)
    return resp

@app.get("/logout")
async def logout():
    response = RedirectResponse("/")
    response.delete_cookie("token")
    return response

# ── Dashboard ────────────────────────────────────────
@app.get("/dashboard")
async def dashboard(request: Request, user=Depends(get_current_user)):
    return templates.TemplateResponse(request, "index.html", {"user": user})

@app.get("/status/{username}")
async def status_page(request: Request, username: str):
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
    return templates.TemplateResponse(request, "status.html", {"monitors": monitors, "username": username})

@app.get("/incidents")
async def incidents_page(request: Request, user=Depends(get_current_user)):
    return templates.TemplateResponse(request, "incidents.html", {"user": user})

@app.get("/vault")
async def vault_page(request: Request, user=Depends(get_current_user)):
    return templates.TemplateResponse(request, "vault.html", {"user": user})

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
        "telegram_token": user.get("telegram_token",""),
        "telegram_chat_id": user.get("telegram_chat_id",""),
        "slack_webhook": user.get("slack_webhook",""),
        "discord_webhook": user.get("discord_webhook",""),
        "webhook_url": user.get("webhook_url",""),
        "email_smtp_host": user.get("email_smtp_host",""),
        "email_smtp_port": user.get("email_smtp_port",587),
        "email_smtp_user": user.get("email_smtp_user",""),
        "email_smtp_pass": user.get("email_smtp_pass",""),
        "email_from": user.get("email_from",""),
    }

@app.post("/api/settings")
async def save_settings(request: Request, user=Depends(get_current_user)):
    data = await request.json()
    tk = data.get("telegram_token","")
    ci = data.get("telegram_chat_id","")
    new_tk = tk if tk else user.get("telegram_token","")
    new_ci = ci if ci else user.get("telegram_chat_id","")
    async with aiosqlite.connect(DB) as db:
        await db.execute("""
            UPDATE users SET telegram_token=?, telegram_chat_id=?, slack_webhook=?,
            discord_webhook=?, webhook_url=?, email_smtp_host=?, email_smtp_port=?,
            email_smtp_user=?, email_smtp_pass=?, email_from=? WHERE id=?
        """, (
            new_tk, new_ci,
            data.get("slack_webhook",""), data.get("discord_webhook",""),
            data.get("webhook_url",""), data.get("email_smtp_host",""),
            data.get("email_smtp_port",587), data.get("email_smtp_user",""),
            data.get("email_smtp_pass",""), data.get("email_from",""),
            user["id"]
        ))
        await db.commit()
    return {"ok": True}

@app.post("/api/telegram/test")
async def test_telegram(user=Depends(get_current_user)):
    await send_telegram(user["telegram_token"], user["telegram_chat_id"],
        "✅ *UptimeWatch*\n🔔 Telegram alerts are working!")
    return {"ok": True}

@app.post("/api/notify/test")
async def test_notify(user=Depends(get_current_user)):
    from monitors import notify_all
    await notify_all(user, "✅ *UptimeWatch*\n🔔 Notification test — all channels!")
    return {"ok": True}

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
    return {"ok": True}

@app.delete("/api/monitors/{monitor_id}")
async def delete_monitor(monitor_id: int, user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        await db.execute("DELETE FROM monitors WHERE id=? AND user_id=?", (monitor_id, user["id"]))
        await db.commit()
    return {"ok": True}

@app.post("/api/check-now/{monitor_id}")
async def check_now(monitor_id: int, user=Depends(get_current_user)):
    from monitors import process_monitor
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("""
            SELECT m.*, u.telegram_token, u.telegram_chat_id, u.slack_webhook,
            u.discord_webhook, u.webhook_url, u.email_smtp_host, u.email_smtp_port,
            u.email_smtp_user, u.email_smtp_pass, u.email_from, u.email
            FROM monitors m JOIN users u ON m.user_id=u.id WHERE m.id=? AND m.user_id=?
        """, (monitor_id, user["id"])) as cur:
            m = await cur.fetchone()
    if m:
        asyncio.create_task(process_monitor(dict(m)))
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
    async with aiosqlite.connect(DB) as db:
        await db.execute("""
            INSERT INTO vault (user_id, name, url, username, password, api_key, notes)
            VALUES (?,?,?,?,?,?,?)
        """, (user["id"], name, data.get("url",""), data.get("username",""),
              pw, ak, data.get("notes","")))
        await db.commit()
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
    async with aiosqlite.connect(DB) as db:
        await db.execute("""
            UPDATE vault SET name=?, url=?, username=?, password=?, api_key=?, notes=?
            WHERE id=? AND user_id=?
        """, (name, data.get("url",""), data.get("username",""),
              pw, ak, data.get("notes",""), vid, user["id"]))
        await db.commit()
    return {"ok": True}

@app.delete("/api/vault/{vid}")
async def delete_vault(vid: int, user=Depends(get_current_user)):
    async with aiosqlite.connect(DB) as db:
        await db.execute("DELETE FROM vault WHERE id=? AND user_id=?", (vid, user["id"]))
        await db.commit()
    return {"ok": True}