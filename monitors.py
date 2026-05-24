import httpx, asyncio, time, socket, ssl, dns.resolver, json, smtplib, os
from datetime import datetime, UTC
from email.mime.text import MIMEText
import aiosqlite

DB = "uptime.db"
BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "8615967875:AAHlQOjOX-RElvN2wwVfYYah-FQ6ALe-5EA")

async def send_telegram(token: str, chat_id: str, text: str):
  t = token or BOT_TOKEN
  if not t or not chat_id: return
  try:
    async with httpx.AsyncClient(timeout=10) as client:
      await client.post(f"https://api.telegram.org/bot{t}/sendMessage",
        json={"chat_id": chat_id, "text": text, "parse_mode": "Markdown"})
  except: pass

async def send_slack(webhook: str, text: str):
  if not webhook: return
  try:
    async with httpx.AsyncClient(timeout=10) as client:
      await client.post(webhook, json={"text": text})
  except: pass

async def send_discord(webhook: str, text: str):
  if not webhook: return
  try:
    async with httpx.AsyncClient(timeout=10) as client:
      await client.post(webhook, json={"content": text})
  except: pass

async def send_webhook(url: str, text: str):
  if not url: return
  try:
    async with httpx.AsyncClient(timeout=10) as client:
      await client.post(url, json={"text": text})
  except: pass

def send_email_sync(host: str, port: int, user: str, pwd: str, from_addr: str, to: str, subject: str, body: str):
  if not host or not user: return
  try:
    msg = MIMEText(body, "plain", "utf-8")
    msg["Subject"] = subject
    msg["From"] = from_addr
    msg["To"] = to
    with smtplib.SMTP(host, port, timeout=15) as s:
      s.starttls()
      s.login(user, pwd)
      s.send_message(msg)
  except: pass

async def notify_all(u: dict, text: str):
  tasks = []
  if u.get("telegram_chat_id"):
    tasks.append(send_telegram(u.get("telegram_token",""), u["telegram_chat_id"], text))
  if u.get("slack_webhook"):
    tasks.append(send_slack(u["slack_webhook"], text))
  if u.get("discord_webhook"):
    tasks.append(send_discord(u["discord_webhook"], text))
  if u.get("webhook_url"):
    tasks.append(send_webhook(u["webhook_url"], text))
  if u.get("email_smtp_host") and u.get("email_from") and u.get("email"):
    import threading
    threading.Thread(target=send_email_sync, args=(
      u["email_smtp_host"], u["email_smtp_port"], u["email_smtp_user"],
      u["email_smtp_pass"], u["email_from"], u["email"],
      "UptimeWatch Alert", text.replace("*", "").replace("`", ""),
    ), daemon=True).start()
  if tasks:
    await asyncio.gather(*tasks, return_exceptions=True)

async def check_ssl(hostname: str) -> tuple:
  try:
    ctx = ssl.create_default_context()
    conn = ctx.wrap_socket(socket.socket(), server_hostname=hostname)
    conn.settimeout(5)
    conn.connect((hostname, 443))
    cert = conn.getpeercert()
    exp = datetime.strptime(cert['notAfter'], "%b %d %H:%M:%S %Y %Z").replace(tzinfo=UTC)
    days = (exp - datetime.now(UTC)).days
    conn.close()
    return True, days, f"{days} days"
  except Exception as e:
    return False, None, str(e)

async def check_dns(domain: str) -> bool:
  try:
    dns.resolver.resolve(domain, 'A')
    return True
  except: return False

async def check_port(host: str, port: int) -> tuple:
  start = time.time()
  try:
    reader, writer = await asyncio.wait_for(asyncio.open_connection(host, port), timeout=10)
    writer.close()
    return True, round((time.time() - start) * 1000, 1)
  except: return False, None

async def check_udp(host: str, port: int) -> tuple:
  start = time.time()
  try:
    _, writer = await asyncio.wait_for(asyncio.open_connection(host, port), timeout=10)
    writer.close()
    return True, round((time.time() - start) * 1000, 1)
  except: return False, None

async def check_http(url: str, keyword: str = "", headers: dict = None, method: str = "GET", expected_status: int = 0) -> tuple:
  start = time.time()
  try:
    async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
      if method == "HEAD":
        resp = await client.head(url, headers=headers)
      else:
        resp = await client.get(url, headers=headers)
    elapsed = round((time.time() - start) * 1000, 1)
    is_up = resp.status_code < 400
    if expected_status and resp.status_code != expected_status:
      is_up = False
    if keyword and keyword not in resp.text:
      is_up = False
    return is_up, elapsed, resp.status_code
  except Exception as e:
    return False, None, str(e)

def in_maintenance(m: dict) -> bool:
  mf, mt = m.get("maintenance_from", ""), m.get("maintenance_to", "")
  if not mf or not mt: return False
  now = datetime.now(UTC)
  try:
    f = datetime.fromisoformat(mf)
    t = datetime.fromisoformat(mt)
    return f <= now <= t
  except: return False

async def run_check(monitor: dict) -> tuple:
  mtype = monitor.get("type", "http")
  headers = {}
  try:
    h = json.loads(monitor.get("custom_headers", "{}"))
    if isinstance(h, dict): headers = h
  except: pass
  method = monitor.get("method", "GET")
  expected = monitor.get("expected_status", 0)
  if mtype == "http":
    return await check_http(monitor["url"], monitor.get("keyword", ""), headers, method, expected)
  elif mtype == "ssl":
    ok, days, msg = await check_ssl(monitor["url"])
    return ok, days, msg
  elif mtype == "port":
    ok, ms = await check_port(monitor["url"], monitor.get("port", 80))
    return ok, ms, None
  elif mtype == "udp":
    ok, ms = await check_udp(monitor["url"], monitor.get("port", 80))
    return ok, ms, None
  elif mtype == "dns":
    ok = await check_dns(monitor["url"])
    return ok, None, None
  elif mtype == "ping":
    proc = await asyncio.create_subprocess_exec("ping", "-c", "1", "-W", "3", monitor["url"],
      stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL)
    await proc.wait()
    return proc.returncode == 0, None, None
  return False, None, None

async def monitor_worker():
  while True:
    try:
      async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("""
          SELECT m.*, u.telegram_token, u.telegram_chat_id, u.slack_webhook, u.discord_webhook,
            u.webhook_url, u.email_smtp_host, u.email_smtp_port, u.email_smtp_user,
            u.email_smtp_pass, u.email_from, u.email
          FROM monitors m JOIN users u ON m.user_id=u.id
        """) as cur:
          monitors = [dict(r) for r in await cur.fetchall()]
      tasks = [process_monitor(m) for m in monitors]
      if tasks:
        await asyncio.gather(*tasks, return_exceptions=True)
    except Exception as e:
      print(f"Worker error: {e}")
    await asyncio.sleep(15)

async def process_monitor(m: dict):
  if in_maintenance(m):
    return
  is_up, elapsed, status_code = await run_check(m)
  now = datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S")
  prev_status = m["status"]

  # update response history (keep last 20)
  history = json.loads(m.get("response_history", "[]"))
  if elapsed is not None:
    history.append(elapsed)
    history = history[-20:]
  history_json = json.dumps(history)

  async with aiosqlite.connect(DB) as db:
    if is_up:
      await db.execute("""
        UPDATE monitors SET status='up', last_check=?, response_time=?,
        down_since=NULL, notified=0,
        uptime_count=uptime_count+1, response_history=? WHERE id=?
      """, (now, elapsed, history_json, m["id"]))
      if m["type"] == "ssl" and status_code:
        ssl_val = status_code if isinstance(status_code, str) else str(status_code)
        await db.execute("UPDATE monitors SET ssl_expiry=? WHERE id=?", (ssl_val, m["id"]))
      if prev_status == "down" and m["notified"]:
        await notify_all(m, f"✅ *RECOVERED*\n🔗 `{m['url']}`\n⏱ {elapsed}ms\n🕐 {now}")
        if m.get("down_since"):
          try:
            ds = datetime.strptime(m["down_since"], "%Y-%m-%d %H:%M:%S")
            dur = int((datetime.now(UTC) - ds.replace(tzinfo=UTC)).total_seconds())
            await db.execute("UPDATE incidents SET ended_at=?, duration=? WHERE monitor_id=? AND ended_at IS NULL",
              (now, dur, m["id"]))
          except: pass
      if elapsed and elapsed > 3000:
        await notify_all(m, f"🐢 *SLOW RESPONSE*\n🔗 `{m['url']}`\n⏱ {elapsed}ms\n🕐 {now}")
    else:
      down_since = m["down_since"] or now
      await db.execute("""
        UPDATE monitors SET status='down', last_check=?, response_time=?,
        down_since=?, down_count=down_count+1, response_history=? WHERE id=?
      """, (now, elapsed, down_since, history_json, m["id"]))
      if not m["notified"]:
        status_text = status_code if status_code else "N/A"
        await notify_all(m, f"🔴 *DOWN ALERT*\n🔗 `{m['url']}`\n❌ {status_text}\n🕐 {now}")
        await db.execute("UPDATE monitors SET notified=1 WHERE id=?", (m["id"],))
        if not m.get("down_since"):
          await db.execute("INSERT INTO incidents (monitor_id, started_at) VALUES (?,?)", (m["id"], now))
    await db.commit()