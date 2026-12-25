import asyncio

class _DB:
    async def __aenter__(self):
        return self
    async def __aexit__(self, *args):
        return False
    async def execute(self, *args, **kwargs):
        return None
    async def fetchone(self, *args, **kwargs):
        return None
    async def fetchall(self, *args, **kwargs):
        return []
    async def commit(self):
        return None

async def init_db():
    pass
