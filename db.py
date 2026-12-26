try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

import asyncio, os, random, re, aiosqlite, sqlite3
from datetime import datetime
from pathlib import Path

_TS_RE = re.compile(r'^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$')

def _pg_params(params):
    result = []
    for p in params:
        if isinstance(p, str) and _TS_RE.match(p):
            result.append(datetime.strptime(p, "%Y-%m-%d %H:%M:%S"))
        else:
            result.append(p)
    return result

# UptimeWatch is currently deployed with PostgreSQL via DATABASE_URL.
# DB_DRIVER can be used to force a specific driver, but DATABASE_URL
# (postgres:// or postgresql://) will auto-detect the postgres driver.
# SQLite is only supported via explicit DRIVER=sqlite.
DRIVER = os.getenv("DB_DRIVER", "postgres")
SQLITE_PATH = os.getenv("DB_PATH", "uptime.db")
DATABASE_URL = os.getenv("DATABASE_URL", "")
DB_SSL_CA = os.getenv("DB_SSL_CA", "")

if DB_SSL_CA and not os.path.isfile(DB_SSL_CA):
    _script_dir = Path(__file__).resolve().parent
    _alt = _script_dir / DB_SSL_CA
    if _alt.is_file():
        DB_SSL_CA = str(_alt)


# ── Pooling strategy ─────────────────────────────────────────────────────────
# Serverless platforms (Vercel) run many short-lived function instances and
# each warm instance keeps its own pool. A big pool per instance exhausts
# Postgres' connection slots ("remaining connection slots are reserved for
# roles with the SUPERUSER attribute"), so serverless gets a tiny, lazy pool
# that releases idle connections quickly. Long-lived deployments (Docker,
# local dev) keep a larger pool as before. Every value is tunable via env.
IS_SERVERLESS = any(
    os.getenv(name)
    for name in ("VERCEL", "VERCEL_ENV", "AWS_LAMBDA_FUNCTION_NAME", "AWS_EXECUTION_ENV", "NOW_REGION")
)


def _env_int(name, default):
    try:
        return max(0, int(float(os.getenv(name, "") or default)))
    except (TypeError, ValueError):
        return default


def _env_float(name, default):
    try:
        return float(os.getenv(name, "") or default)
    except (TypeError, ValueError):
        return default


POOL_MIN = _env_int("DB_POOL_MIN", 0 if IS_SERVERLESS else 1)
_REQUESTED_POOL_MAX = _env_int("DB_POOL_MAX", 1 if IS_SERVERLESS else 10)
# Hard cap on serverless: Vercel creates many concurrent instances, each with
# its own pool — a per-instance max above 1 multiplied by instance count is
# what exhausts small Postgres plans (Aiven hobby ≈ 22 usable slots).
POOL_MAX = max(1, POOL_MIN, min(_REQUESTED_POOL_MAX, 1)) if IS_SERVERLESS else max(1, POOL_MIN, _REQUESTED_POOL_MAX)
POOL_IDLE_SECONDS = _env_float("DB_POOL_IDLE_SECONDS", 5.0 if IS_SERVERLESS else 300.0)
if IS_SERVERLESS:
    POOL_IDLE_SECONDS = min(POOL_IDLE_SECONDS, 10.0)
# When Postgres reports "too many connections", keep retrying until this
# deadline — slots free up constantly as other instances idle out (≤10s).
BUSY_WAIT_SECONDS = _env_float("DB_BUSY_WAIT_SECONDS", 12.0 if IS_SERVERLESS else 3.0)
CONNECT_TIMEOUT = _env_float("DB_CONNECT_TIMEOUT", 8.0)
ACQUIRE_TIMEOUT = _env_float("DB_ACQUIRE_TIMEOUT", 10.0)
COMMAND_TIMEOUT = _env_float("DB_COMMAND_TIMEOUT", 30.0)
CONNECT_RETRIES = min(6, _env_int("DB_CONNECT_RETRIES", 3))


class DBUnavailable(RuntimeError):
    """The database could not accept a connection right now (mapped to HTTP 503)."""


def _is_transient_db_error(exc: BaseException) -> bool:
    if isinstance(exc, (OSError, asyncio.TimeoutError)):
        return True
    return type(exc).__name__ in {
        "TooManyConnectionsError",
        "CannotConnectNowError",
        "ConnectionFailureError",
        "ConnectionDoesNotExistError",
        "PostgresConnectionError",
        "OperationalError",
    }


def _pg_statement_cache_size() -> int:
    url = DATABASE_URL.lower()
    # Transaction-mode poolers (Neon pooler / PgBouncer) do not support
    # prepared statements, and serverless gains nothing from per-connection
    # statement caches because connections are short-lived.
    if IS_SERVERLESS or "pgbouncer=true" in url or ":6543" in url or "pooler" in url:
        return 0
    return 100


_pool = None
_pool_loop = None
_pool_lock = None


def _pool_alive(pool) -> bool:
    if pool is None:
        return False
    try:
        if hasattr(pool, "is_closing"):
            return not pool.is_closing()
        return not bool(getattr(pool, "closed", False))
    except Exception:
        return False


async def _create_pg_pool():
    import asyncpg, ssl as _ssl
    _ssl_ctx = _ssl.create_default_context()
    _ssl_ctx.check_hostname = False
    _ssl_ctx.verify_mode = _ssl.CERT_NONE
    # Strip sslmode/query params from URL — asyncpg uses the ssl kwarg instead
    _url = DATABASE_URL.split("?")[0]
    kwargs = dict(
        ssl=_ssl_ctx,
        min_size=POOL_MIN,
        max_size=POOL_MAX,
        max_inactive_connection_lifetime=POOL_IDLE_SECONDS,
        timeout=CONNECT_TIMEOUT,
        command_timeout=COMMAND_TIMEOUT,
        statement_cache_size=_pg_statement_cache_size(),
    )
    last_exc = None
    for attempt in range(CONNECT_RETRIES + 1):
        try:
            return await asyncpg.create_pool(_url, **kwargs)
        except Exception as e:
            last_exc = e
            if not _is_transient_db_error(e) or attempt >= CONNECT_RETRIES:
                break
            delay = min(2.0, 0.25 * (2 ** attempt)) + random.uniform(0, 0.15)
            print(f"[DB] postgres connect attempt {attempt + 1} failed ({type(e).__name__}: {e}); retrying in {delay:.2f}s")
            await asyncio.sleep(delay)
    print(f"[DB] postgres connection error: {last_exc}")
    raise DBUnavailable(str(last_exc)) from last_exc


async def _create_mysql_pool():
    import aiomysql
    import ssl as ssl_module
    ssl_ctx = None
    if DB_SSL_CA and os.path.isfile(DB_SSL_CA):
        ssl_ctx = ssl_module.create_default_context(cafile=DB_SSL_CA)
        ssl_ctx.check_hostname = False
        ssl_ctx.verify_mode = ssl_module.CERT_REQUIRED
    last_exc = None
    for attempt in range(CONNECT_RETRIES + 1):
        try:
            return await aiomysql.create_pool(
                host=os.getenv("DB_HOST", "localhost"),
                port=int(os.getenv("DB_PORT", "4000")),
                user=os.getenv("DB_USER", "root"),
                password=os.getenv("DB_PASSWORD", ""),
                db=os.getenv("DB_NAME", "test"),
                cursorclass=aiomysql.cursors.DictCursor,
                ssl=ssl_ctx,
                minsize=POOL_MIN,
                maxsize=POOL_MAX,
                connect_timeout=max(1, int(CONNECT_TIMEOUT)),
            )
        except Exception as e:
            last_exc = e
            if not _is_transient_db_error(e) or attempt >= CONNECT_RETRIES:
                break
            delay = min(2.0, 0.25 * (2 ** attempt)) + random.uniform(0, 0.15)
            print(f"[DB] mysql connect attempt {attempt + 1} failed ({type(e).__name__}: {e}); retrying in {delay:.2f}s")
            await asyncio.sleep(delay)
    print(f"[DB] mysql connection error: {last_exc}")
    raise DBUnavailable(str(last_exc)) from last_exc


async def get_pool():
    global _pool, _pool_loop, _pool_lock
    loop = asyncio.get_running_loop()
    if _pool_loop is loop and _pool_alive(_pool):
        return _pool
    if _pool_loop is not loop or _pool_lock is None:
        # A pool is bound to the event loop that created it. Serverless
        # runtimes may hand each invocation a new loop, so drop the stale one
        # (freeing its sockets where possible) and start fresh on this loop.
        if _pool is not None and _pool_loop is not loop:
            _terminate_pool_now(_pool)
        _pool = None
        _pool_loop = loop
        _pool_lock = asyncio.Lock()
    async with _pool_lock:
        if _pool_alive(_pool):
            return _pool
        _pool = None
        if DRIVER == "postgres":
            _pool = await _create_pg_pool()
        elif DRIVER == "mysql":
            _pool = await _create_mysql_pool()
        return _pool


def _terminate_pool_now(pool) -> None:
    """Best-effort synchronous teardown for a pool whose loop is gone."""
    if pool is None:
        return
    try:
        if hasattr(pool, "terminate"):
            pool.terminate()  # asyncpg (sync): closes every socket immediately
        elif hasattr(pool, "close"):
            res = pool.close()
            if asyncio.iscoroutine(res):
                res.close()  # never awaited; avoid "coroutine was never awaited"
    except RuntimeError as e:
        # The old loop is already closed; sockets are gone with it.
        if "Event loop is closed" not in str(e):
            print(f"[DB] stale pool cleanup warning: {e}")
    except Exception as e:
        print(f"[DB] stale pool cleanup warning: {e}")


async def close_pool():
    """Close and forget the cached pool (safe to call at shutdown or on errors)."""
    global _pool, _pool_loop, _pool_lock
    pool, loop = _pool, _pool_loop
    _pool = None
    _pool_loop = None
    _pool_lock = None
    if pool is None:
        return
    try:
        current = asyncio.get_running_loop()
    except RuntimeError:
        current = None
    if loop is not None and current is not loop:
        # Pool belongs to a dead event loop; free its sockets synchronously.
        _terminate_pool_now(pool)
        return
    try:
        if hasattr(pool, "terminate"):
            # asyncpg: closes every connection immediately, releases slots now.
            pool.terminate()
        elif hasattr(pool, "close"):
            res = pool.close()
            if asyncio.iscoroutine(res):
                await res
            if hasattr(pool, "wait_closed"):
                wc = pool.wait_closed()
                if asyncio.iscoroutine(wc):
                    await wc
    except Exception as e:
        print(f"[DB] error closing pool: {e}")


def _convert_placeholders(sql: str) -> str:
    if DRIVER == "postgres":
        i = 0
        result = []
        for c in sql:
            if c == '?':
                i += 1
                result.append(f'${i}')
            else:
                result.append(c)
        return ''.join(result)
    if DRIVER == "mysql":
        return sql.replace('?', '%s')
    return sql

class _DB:
    def __init__(self):
        self._conn = None
        self._cursor = None
        self._pool = None

    async def connect(self):
        if DRIVER == "sqlite":
            try:
                self._conn = await aiosqlite.connect(SQLITE_PATH)
                self._conn.row_factory = sqlite3.Row
            except Exception as e:
                print(f"[DB] SQLite connection error: {e}")
                raise
            return self

        last_exc = None
        loop = asyncio.get_running_loop()
        busy_deadline = loop.time() + BUSY_WAIT_SECONDS
        attempt = 0
        while True:
            try:
                pool = await get_pool()
                if DRIVER == "postgres":
                    self._conn = await pool.acquire(timeout=ACQUIRE_TIMEOUT)
                else:
                    self._conn = await pool.acquire()
                self._pool = pool
                if DRIVER == "mysql":
                    self._cursor = await self._conn.cursor()
                return self
            except DBUnavailable:
                raise
            except Exception as e:
                last_exc = e
                if type(e).__name__ == "TooManyConnectionsError":
                    # Free this instance's slots, then wait for others to idle out.
                    await close_pool()
                    if loop.time() < busy_deadline:
                        delay = min(1.0, 0.3 * (attempt + 1)) + random.uniform(0, 0.2)
                        print(f"[DB] {DRIVER} busy (too many connections); waiting {delay:.2f}s for a slot")
                        await asyncio.sleep(delay)
                        continue
                if not _is_transient_db_error(e) or attempt >= CONNECT_RETRIES:
                    break
                delay = min(2.0, 0.25 * (2 ** attempt)) + random.uniform(0, 0.15)
                print(f"[DB] {DRIVER} acquire attempt {attempt + 1} failed ({type(e).__name__}: {e}); retrying in {delay:.2f}s")
                attempt += 1
                await asyncio.sleep(delay)
        print(f"[DB] {DRIVER} connection error: {last_exc}")
        raise DBUnavailable(str(last_exc)) from last_exc

    async def close(self):
        if not self._conn:
            return
        conn, cursor, pool = self._conn, self._cursor, self._pool
        self._conn = None
        self._cursor = None
        self._pool = None
        if DRIVER == "sqlite":
            try:
                await conn.close()
            except Exception as e:
                print(f"[DB] sqlite close error: {e}")
            return
        if DRIVER == "mysql" and cursor:
            try:
                await cursor.close()
            except Exception:
                pass
        try:
            if _pool_alive(pool):
                await pool.release(conn)
                return
        except Exception as e:
            print(f"[DB] release error: {e}")
        # Pool was closed/terminated while the connection was checked out.
        try:
            res = conn.close()
            if asyncio.iscoroutine(res):
                await res
        except Exception:
            pass

    async def __aenter__(self):
        await self.connect()
        return self

    async def __aexit__(self, *args):
        await self.close()

    async def execute(self, sql: str, params: list = None):
        sql = _convert_placeholders(sql)
        if params is None:
            params = []
        try:
            if DRIVER == "mysql":
                await self._cursor.execute(sql, params)
                return self._cursor
            elif DRIVER == "postgres":
                return await self._conn.execute(sql, *_pg_params(params))
            else:
                return await self._conn.execute(sql, params)
        except Exception as e:
            print(f"[DB] Execute error: {e}\nSQL: {sql}\nParams: {params}")
            raise

    async def executemany(self, sql: str, params_list: list):
        sql = _convert_placeholders(sql)
        if DRIVER == "mysql":
            await self._cursor.executemany(sql, params_list)
        elif DRIVER == "postgres":
            await self._conn.executemany(sql, params_list)
        else:
            await self._conn.executemany(sql, params_list)

    async def commit(self):
        if DRIVER == "sqlite":
            await self._conn.commit()
        elif DRIVER == "mysql":
            await self._conn.commit()

    async def fetchone(self, sql: str, params: list = None):
        if params is None:
            params = []
        try:
            if DRIVER == "mysql":
                await self.execute(sql, params)
                row = await self._cursor.fetchone()
                return dict(row) if row else None
            elif DRIVER == "postgres":
                row = await self._conn.fetchrow(_convert_placeholders(sql), *_pg_params(params))
                return dict(row) if row else None
            else:
                async with self._conn.execute(sql, params) as cur:
                    row = await cur.fetchone()
                return dict(row) if row else None
        except Exception as e:
            print(f"[DB] Fetchone error: {e}\nSQL: {sql}\nParams: {params}")
            raise

    async def fetchall(self, sql: str, params: list = None):
        if params is None:
            params = []
        try:
            if DRIVER == "mysql":
                await self.execute(sql, params)
                rows = await self._cursor.fetchall()
                return [dict(r) for r in rows]
            elif DRIVER == "postgres":
                rows = await self._conn.fetch(_convert_placeholders(sql), *_pg_params(params))
                return [dict(r) for r in rows]
            else:
                async with self._conn.execute(sql, params) as cur:
                    rows = await cur.fetchall()
                return [dict(r) for r in rows]
        except Exception as e:
            print(f"[DB] Fetchall error: {e}\nSQL: {sql}\nParams: {params}")
            raise
