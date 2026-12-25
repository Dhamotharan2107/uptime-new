import asyncio
import os
from db import _DB

async def get_user_stats():
    print("Connecting to Neon DB...")
    try:
        async with _DB() as db:
            users = await db.fetchall("SELECT username FROM users")
            count = len(users)
            names = [user['username'] for user in users]
            print(f"\nTotal Users: {count}")
            print("Usernames:")
            for name in names:
                print(f"- {name}")
    except Exception as e:
        print(f"Error connecting to Neon DB: {e}")

if __name__ == "__main__":
    asyncio.run(get_user_stats())
