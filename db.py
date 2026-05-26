from dotenv import load_dotenv
load_dotenv()

import os, aiosqlite, asyncpg
from typing import Optional, Any

DRIVER = os.getenv("DB_DRIVER", "sqlite").lower()
SQLITE_PATH = os.getenv("DB_PATH", "uptime.db")
DATABASE_URL = os.getenv("DATABASE_URL", "")

_postgres_pool = None

async def get_pool():
    global _postgres_pool
    if DRIVER == "postgres" and _postgres_pool is None:
        _postgres_pool = await asyncpg.create_pool(DATABASE_URL)
    return _postgres_pool

class _DB:
    def __init__(self):
        self._conn = None

    async def connect(self):
        if DRIVER == "postgres":
            pool = await get_pool()
            self._conn = await pool.acquire()
        else:
            self._conn = await aiosqlite.connect(SQLITE_PATH)
        return self

    async def close(self):
        if self._conn:
            if DRIVER == "postgres":
                pool = await get_pool()
                await pool.release(self._conn)
            else:
                await self._conn.close()

    async def __aenter__(self):
        await self.connect()
        return self

    async def __aexit__(self, *args):
        await self.close()

    async def execute(self, sql: str, params: Optional[list] = None):
        if DRIVER == "postgres":
            return await self._conn.execute(sql, *(params or []))
        else:
            return await self._conn.execute(sql, params or [])

    async def executemany(self, sql: str, params_list: list):
        if DRIVER == "postgres":
            await self._conn.executemany(sql, params_list)
        else:
            await self._conn.executemany(sql, params_list)

    async def commit(self):
        if DRIVER == "sqlite":
            await self._conn.commit()

    async def fetchone(self, sql: str, params: Optional[list] = None):
        if DRIVER == "postgres":
            row = await self._conn.fetchrow(sql, *(params or []))
            return dict(row) if row else None
        else:
            async with self._conn.execute(sql, params or []) as cur:
                row = await cur.fetchone()
            return dict(row) if row else None

    async def fetchall(self, sql: str, params: Optional[list] = None):
        if DRIVER == "postgres":
            rows = await self._conn.fetch(sql, *(params or []))
            return [dict(r) for r in rows]
        else:
            async with self._conn.execute(sql, params or []) as cur:
                rows = await cur.fetchall()
            return [dict(r) for r in rows]
