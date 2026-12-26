"""Portfolio ingest helpers.

Receives page-view and contact-form events from an external site
(dhamotharan.in) and stores them next to the rest of the app data.

Auth model: every user owns a random ``portfolio_api_key``. The public
ingest endpoints require it in the ``X-Api-Key`` header, so a request can
only ever write into the account that owns that key.
"""

import secrets
import time

from db import _DB
from database import PK, _ensure_column


# ---------------------------------------------------------------------------
# Schema
# ---------------------------------------------------------------------------

async def init_portfolio():
    """Create the portfolio tables / API-key column. Safe to call repeatedly."""
    async with _DB() as db:
        await _ensure_column(db, "users", "portfolio_api_key", "TEXT DEFAULT ''")

        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS portfolio_visits (
                id {PK},
                user_id INTEGER NOT NULL,
                path TEXT DEFAULT '/',
                url TEXT DEFAULT '',
                referrer TEXT DEFAULT '',
                title TEXT DEFAULT '',
                screen TEXT DEFAULT '',
                language TEXT DEFAULT '',
                timezone TEXT DEFAULT '',
                user_agent TEXT DEFAULT '',
                ip TEXT DEFAULT '',
                country TEXT DEFAULT '',
                city TEXT DEFAULT '',
                session_id TEXT DEFAULT '',
                duration INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS portfolio_contacts (
                id {PK},
                user_id INTEGER NOT NULL,
                name TEXT DEFAULT '',
                email TEXT DEFAULT '',
                phone TEXT DEFAULT '',
                subject TEXT DEFAULT '',
                message TEXT DEFAULT '',
                page TEXT DEFAULT '',
                user_agent TEXT DEFAULT '',
                ip TEXT DEFAULT '',
                country TEXT DEFAULT '',
                is_read INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Index creation is best-effort: MySQL/TiDB < 8.0 has no IF NOT EXISTS
        # for indexes, and a missing index only costs a little query speed.
        for stmt in (
            "CREATE INDEX IF NOT EXISTS idx_pv_user_created ON portfolio_visits (user_id, created_at)",
            "CREATE INDEX IF NOT EXISTS idx_pc_user_created ON portfolio_contacts (user_id, created_at)",
        ):
            try:
                await db.execute(stmt)
            except Exception:
                pass

        await db.commit()
    print("[portfolio] tables ready")


# ---------------------------------------------------------------------------
# API keys
# ---------------------------------------------------------------------------

def _new_key() -> str:
    return "pf_" + secrets.token_urlsafe(32)


async def ensure_api_key(user_id: int) -> str:
    """Return the user's portfolio key, generating one on first use."""
    async with _DB() as db:
        row = await db.fetchone(
            "SELECT portfolio_api_key FROM users WHERE id=?", [user_id]
        )
        key = (row or {}).get("portfolio_api_key") or ""
        if key:
            return key
        key = _new_key()
        await db.execute(
            "UPDATE users SET portfolio_api_key=? WHERE id=?", [key, user_id]
        )
        await db.commit()
    return key


async def rotate_api_key(user_id: int) -> str:
    key = _new_key()
    async with _DB() as db:
        await db.execute(
            "UPDATE users SET portfolio_api_key=? WHERE id=?", [key, user_id]
        )
        await db.commit()
    return key


async def user_for_key(api_key: str):
    """Resolve an API key to its (enabled) user row, or None."""
    if not api_key or not api_key.startswith("pf_"):
        return None
    async with _DB() as db:
        return await db.fetchone(
            "SELECT id, username, email, telegram_chat_id FROM users "
            "WHERE portfolio_api_key=? AND COALESCE(disabled,0)=0",
            [api_key],
        )


# ---------------------------------------------------------------------------
# Best-effort rate limiting
# ---------------------------------------------------------------------------
# In-memory only: good enough to stop a single client hammering the endpoint.
# Serverless instances do not share this dict, so it is a speed bump, not a
# security boundary.

_buckets: dict[str, list[float]] = {}


def rate_limited(bucket_key: str, limit: int, window_seconds: int) -> bool:
    now = time.time()
    hits = [t for t in _buckets.get(bucket_key, []) if now - t < window_seconds]
    if len(hits) >= limit:
        _buckets[bucket_key] = hits
        return True
    hits.append(now)
    _buckets[bucket_key] = hits

    # Keep the dict from growing forever under heavy traffic.
    if len(_buckets) > 5000:
        for k in [k for k, v in _buckets.items() if not v or now - v[-1] > 3600]:
            _buckets.pop(k, None)
    return False


# ---------------------------------------------------------------------------
# Request metadata
# ---------------------------------------------------------------------------

def client_meta(request) -> dict:
    forwarded = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
    ip = (
        forwarded
        or request.headers.get("x-real-ip")
        or (request.client.host if request.client else "")
        or ""
    )
    return {
        "ip": ip[:64],
        "user_agent": (request.headers.get("user-agent") or "")[:500],
        "country": (
            request.headers.get("x-vercel-ip-country")
            or request.headers.get("cf-ipcountry")
            or ""
        )[:8],
        "city": (request.headers.get("x-vercel-ip-city") or "")[:80],
    }
