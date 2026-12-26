import os

BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "")

async def send_telegram(token: str, chat_id: str, text: str):
  import httpx
  t = token or BOT_TOKEN
  if not t or not chat_id: return
  try:
    async with httpx.AsyncClient(timeout=10) as client:
      await client.post(f"https://api.telegram.org/bot{t}/sendMessage",
        json={"chat_id": chat_id, "text": text, "parse_mode": "Markdown"})
  except: pass

async def notify_all(u: dict, text: str):
  if u.get("telegram_chat_id"):
    await send_telegram(BOT_TOKEN, u["telegram_chat_id"], text)