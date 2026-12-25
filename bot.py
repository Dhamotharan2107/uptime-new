import os

BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "")

async def poll_bot():
    while True:
        import asyncio
        await asyncio.sleep(60)

async def get_bot_username():
    return None
