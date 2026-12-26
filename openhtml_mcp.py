"""OpenHTML MCP server, ported into UptimeWatch/OpenTrack.

Endpoint: ``/api/mcp`` (MCP Streamable HTTP, *stateless*, JSON responses —
the same shape as `opendrap/openhtml`'s Next.js server). Any MCP client
(Opencode, Claude Code/Desktop, Cursor, VS Code, MCP Inspector) can manage
the same bucket workspace the Storage/Websites screens use.

Authentication (first match wins):
  1. OAuth 2.1 access token (JWT, 1 h) issued by ``/api/oauth/*`` below —
     discovered via ``/.well-known/oauth-protected-resource``.
  2. Personal access token (``ot_pat_…``) created in Settings → MCP.
  3. Legacy static token: ``MCP_AUTH_TOKEN`` + ``MCP_USERNAME`` env vars.
  4. The normal OpenTrack session cookie (handy for curl/browser tests).

Scopes gate the tool list exactly like OpenHTML: ``files:read`` ·
``files:write`` · ``tasks:read`` · ``tasks:write``. Every token is bound to
one user's bucket root (``<username>/``), so an MCP client can never wander
into another user's files, and internal keys are never reachable.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, quote, urlparse

from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse, Response

import storage as objstore
from db import DRIVER, _DB

# ── Constants (mirroring openhtml/src/lib/oauth.ts) ──────────────────────────

SCOPES = ["files:read", "files:write", "tasks:read", "tasks:write"]
SCOPE_LABELS = {
    "files:read": ("View your files", "List folders, search, inspect and read files in your workspace."),
    "files:write": ("Manage your files", "Upload, create folders, move and delete files in your workspace."),
    "tasks:read": ("View your tasks", "See your tasks, due dates and comments."),
    "tasks:write": ("Manage your tasks", "Create, update, complete and delete tasks."),
}
ACCESS_TOKEN_TTL_SECONDS = 60 * 60
REFRESH_TOKEN_TTL = timedelta(days=30)
AUTH_CODE_TTL = timedelta(minutes=5)
MAX_UPLOAD_BYTES = 2_500_000
MAX_READ_BYTES = 2_000_000
HARD_READ_CAP = 5_000_000
SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"]
_SERVER_VERSION = "1.2.0"
CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version, X-MCP-Token",
    "Access-Control-Expose-Headers": "Mcp-Session-Id, WWW-Authenticate",
    "Access-Control-Max-Age": "86400",
}

_PK = "INTEGER PRIMARY KEY AUTOINCREMENT" if DRIVER == "sqlite" else "SERIAL PRIMARY KEY"


# ── Small helpers ─────────────────────────────────────────────────────────────

def _now() -> datetime:
    return datetime.now(timezone.utc)


def _ts(dt: datetime | None = None) -> str:
    return (dt or _now()).strftime("%Y-%m-%d %H:%M:%S")


def _parse_ts(value) -> datetime | None:
    if not value:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except Exception:
        return None


def _sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def _b64url_sha256(value: str) -> str:
    digest = hashlib.sha256(value.encode()).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


def _safe_rel(p: str = "") -> str:
    parts = []
    for seg in str(p or "").replace("\\", "/").split("/"):
        seg = seg.strip()
        if seg and seg not in (".", ".."):
            parts.append(seg)
    return "/".join(parts)


def _normalize_scopes(value) -> list:
    if isinstance(value, str):
        wanted = set(value.split())
    elif isinstance(value, (list, tuple, set)):
        wanted = {str(v).strip() for v in value}
    else:
        wanted = set()
    return [s for s in SCOPES if s in wanted] or list(SCOPES)


def _oauth_secret() -> str:
    dedicated = (os.getenv("MCP_OAUTH_SECRET") or "").strip()
    if dedicated:
        return dedicated
    base = (os.getenv("JWT_SECRET") or "CHANGE_THIS_SECRET_KEY_2024").strip()
    return f"{base}:mcp-oauth"


def issuer_for(request) -> str:
    configured = (os.getenv("PUBLIC_BASE_URL") or "").strip().strip("/")
    host = ""
    try:
        host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip()
    except Exception:
        host = ""
    proto = ""
    try:
        proto = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip()
    except Exception:
        proto = ""
    if not proto:
        try:
            proto = request.url.scheme or "https"
        except Exception:
            proto = "https"
    is_local = bool(re.match(r"^(localhost|127\.0\.0\.1|\[::1\]|::1)(:\d+)?$", host or "", re.I))
    if configured and not is_local:
        return configured
    if host:
        return f"{proto}://{host}".rstrip("/")
    try:
        return str(request.base_url).rstrip("/")
    except Exception:
        return configured


def protected_resource_metadata(issuer: str) -> dict:
    return {
        "resource": f"{issuer}/api/mcp",
        "resource_name": "OpenTrack MCP",
        "authorization_servers": [issuer],
        "bearer_methods_supported": ["header"],
        "scopes_supported": list(SCOPES),
        "resource_documentation": f"{issuer}/",
    }


def authorization_server_metadata(issuer: str) -> dict:
    return {
        "issuer": issuer,
        "authorization_endpoint": f"{issuer}/oauth/authorize",
        "token_endpoint": f"{issuer}/api/oauth/token",
        "registration_endpoint": f"{issuer}/api/oauth/register",
        "revocation_endpoint": f"{issuer}/api/oauth/revoke",
        "scopes_supported": list(SCOPES),
        "response_types_supported": ["code"],
        "response_modes_supported": ["query"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "token_endpoint_auth_methods_supported": ["none", "client_secret_post", "client_secret_basic"],
        "revocation_endpoint_auth_methods_supported": ["none", "client_secret_post", "client_secret_basic"],
        "code_challenge_methods_supported": ["S256"],
        "service_documentation": f"{issuer}/",
        "authorization_response_iss_parameter_supported": True,
    }


async def _read_form(request):
    """Parse an urlencoded (or JSON) body into (single-values, multi-values).

    ``request.form()`` returns an empty FormData behind Starlette's
    BaseHTTPMiddleware (used for CORS), so OAuth form posts are parsed from
    the raw cached body instead.
    """
    content_type = (request.headers.get("content-type") or "").lower()
    if "application/json" in content_type:
        try:
            data = await request.json()
            single = {k: str(v) for k, v in (data or {}).items()}
            return single, {k: [str(v)] for k, v in (data or {}).items()}
        except Exception:
            return {}, {}
    raw = await request.body()
    parsed = parse_qs(raw.decode("utf-8", errors="replace"), keep_blank_values=True)
    single = {k: vals[0] for k, vals in parsed.items() if vals}
    return single, parsed


def _is_allowed_redirect_uri(uri: str) -> bool:
    if not uri or len(uri) > 2048:
        return False
    try:
        u = urlparse(uri)
    except Exception:
        return False
    if u.fragment or u.username or u.password:
        return False
    if u.scheme == "https":
        return True
    if u.scheme == "http" and re.match(r"^(localhost|127\.0\.0\.1|\[::1\]|::1)(:\d+)?$", u.netloc or "", re.I):
        return True
    return False


# ── Schema (lazy: serverless cold starts may skip init_db migrations) ────────

_TABLES_READY = False
_TABLES_LOCK = asyncio.Lock()

_DDL = [
    f"""CREATE TABLE IF NOT EXISTS mcp_api_tokens (
        id {_PK}, user_id INTEGER NOT NULL, name TEXT DEFAULT '', token_prefix TEXT DEFAULT '',
        token_hash TEXT NOT NULL, scope TEXT DEFAULT '', created_at TEXT DEFAULT '',
        last_used_at TEXT DEFAULT '', revoked_at TEXT DEFAULT '')""",
    f"""CREATE TABLE IF NOT EXISTS mcp_oauth_clients (
        client_id TEXT PRIMARY KEY, client_secret_hash TEXT DEFAULT '', client_name TEXT DEFAULT '',
        redirect_uris TEXT DEFAULT '[]', auth_method TEXT DEFAULT 'none', created_at TEXT DEFAULT '')""",
    f"""CREATE TABLE IF NOT EXISTS mcp_oauth_codes (
        code_hash TEXT PRIMARY KEY, client_id TEXT NOT NULL, user_id INTEGER NOT NULL,
        username TEXT DEFAULT '', redirect_uri TEXT DEFAULT '', code_challenge TEXT DEFAULT '',
        scope TEXT DEFAULT '', expires_at TEXT DEFAULT '', used INTEGER DEFAULT 0, created_at TEXT DEFAULT '')""",
    f"""CREATE TABLE IF NOT EXISTS mcp_oauth_grants (
        id TEXT PRIMARY KEY, client_id TEXT NOT NULL, client_name TEXT DEFAULT '',
        user_id INTEGER NOT NULL, username TEXT DEFAULT '', scope TEXT DEFAULT '',
        refresh_hash TEXT DEFAULT '', prev_refresh_hash TEXT DEFAULT '', refresh_expires_at TEXT DEFAULT '',
        created_at TEXT DEFAULT '', last_used_at TEXT DEFAULT '', revoked_at TEXT DEFAULT '')""",
    f"""CREATE TABLE IF NOT EXISTS workspace_tasks (
        id {_PK}, user_id INTEGER NOT NULL, title TEXT NOT NULL, description TEXT DEFAULT '',
        status TEXT DEFAULT 'todo', priority TEXT DEFAULT 'medium', category TEXT DEFAULT '',
        assignee TEXT DEFAULT '', due_date TEXT DEFAULT '', reminder TEXT DEFAULT '',
        comments TEXT DEFAULT '[]', created_at TEXT DEFAULT '', updated_at TEXT DEFAULT '')""",
]


async def ensure_tables() -> None:
    global _TABLES_READY
    if _TABLES_READY:
        return
    async with _TABLES_LOCK:
        if _TABLES_READY:
            return
        async with _DB() as db:
            for statement in _DDL:
                try:
                    await db.execute(statement)
                except Exception as e:
                    print(f"[mcp] table init warning: {e}")
            await db.commit()
        _TABLES_READY = True


async def _user_by_id(user_id) -> dict | None:
    async with _DB() as db:
        return await db.fetchone("SELECT * FROM users WHERE id=?", [user_id])


async def _user_by_username(username: str) -> dict | None:
    async with _DB() as db:
        return await db.fetchone("SELECT * FROM users WHERE username=?", [username])


def _public_user(user: dict) -> dict:
    return {"id": user.get("id"), "username": user.get("username")}


# ── Personal access tokens ────────────────────────────────────────────────────

async def create_api_token(user: dict, name: str, scopes) -> tuple[dict, str]:
    await ensure_tables()
    full = "ot_pat_" + secrets.token_urlsafe(32)
    scope_str = " ".join(_normalize_scopes(scopes))
    async with _DB() as db:
        await db.execute(
            "INSERT INTO mcp_api_tokens (user_id, name, token_prefix, token_hash, scope, created_at) VALUES (?,?,?,?,?,?)",
            [user["id"], (name or "MCP token").strip()[:60] or "MCP token", full[:14], _sha256(full), scope_str, _ts()],
        )
        await db.commit()
        row = await db.fetchone("SELECT * FROM mcp_api_tokens WHERE token_hash=?", [_sha256(full)])
    return row, full


async def list_api_tokens(user_id) -> list:
    await ensure_tables()
    async with _DB() as db:
        rows = await db.fetchall("SELECT * FROM mcp_api_tokens WHERE user_id=? ORDER BY id DESC LIMIT 100", [user_id])
    return [
        {
            "id": r.get("id"), "name": r.get("name"), "prefix": r.get("token_prefix"),
            "scopes": _normalize_scopes(r.get("scope") or ""), "created_at": r.get("created_at"),
            "last_used_at": r.get("last_used_at"), "revoked": bool(r.get("revoked_at")),
        }
        for r in rows
    ]


async def revoke_api_token(user_id, token_id) -> bool:
    await ensure_tables()
    async with _DB() as db:
        await db.execute(
            "UPDATE mcp_api_tokens SET revoked_at=? WHERE id=? AND user_id=? AND (revoked_at IS NULL OR revoked_at='')",
            [_ts(), token_id, user_id],
        )
        await db.commit()
        row = await db.fetchone("SELECT revoked_at FROM mcp_api_tokens WHERE id=? AND user_id=?", [token_id, user_id])
    return bool(row and row.get("revoked_at"))


# ── OAuth clients / codes / grants ────────────────────────────────────────────

async def _get_client(client_id: str) -> dict | None:
    await ensure_tables()
    async with _DB() as db:
        return await db.fetchone("SELECT * FROM mcp_oauth_clients WHERE client_id=?", [client_id])


def _parse_client_auth(request, body: dict) -> tuple[str, str | None]:
    """(client_id, secret) from Basic header or form params."""
    header = request.headers.get("authorization") or ""
    if header.lower().startswith("basic "):
        try:
            decoded = base64.b64decode(header.split(None, 1)[1]).decode()
            cid, _, secret_ = decoded.partition(":")
            return cid, secret_ or None
        except Exception:
            pass
    return (body.get("client_id") or "").strip(), (body.get("client_secret") or None)


def _client_secret_ok(client: dict, secret: str | None) -> bool:
    expected = client.get("client_secret_hash") or ""
    if not expected:
        return True  # public client (PKCE protected)
    if not secret:
        return False
    return hmac.compare_digest(_sha256(secret), expected)


async def register_client(body: dict) -> tuple[int, dict]:
    await ensure_tables()
    redirect_uris = body.get("redirect_uris") or []
    if not isinstance(redirect_uris, list) or not redirect_uris:
        return 400, {"error": "invalid_redirect_uri", "error_description": "redirect_uris is required."}
    for uri in redirect_uris:
        if not _is_allowed_redirect_uri(str(uri)):
            return 400, {"error": "invalid_redirect_uri", "error_description": f"Redirect URI not allowed: {uri}"}
    auth_method = str(body.get("token_endpoint_auth_method") or "none").strip() or "none"
    client_id = "otc_" + secrets.token_urlsafe(16).replace("-", "").replace("_", "")[:24]
    secret_ = None
    secret_hash = ""
    if auth_method != "none":
        secret_ = "ot_secret_" + secrets.token_urlsafe(32)
        secret_hash = _sha256(secret_)
    client_name = str(body.get("client_name") or "MCP client")[:80]
    async with _DB() as db:
        await db.execute(
            "INSERT INTO mcp_oauth_clients (client_id, client_secret_hash, client_name, redirect_uris, auth_method, created_at) VALUES (?,?,?,?,?,?)",
            [client_id, secret_hash, client_name, json.dumps([str(u) for u in redirect_uris]), auth_method, _ts()],
        )
        await db.commit()
    payload = {
        "client_id": client_id,
        "client_name": client_name,
        "redirect_uris": [str(u) for u in redirect_uris],
        "token_endpoint_auth_method": auth_method,
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "response_types_supported": ["code"],
        "client_id_issued_at": int(_now().timestamp()),
    }
    if secret_:
        payload["client_secret"] = secret_
        payload["client_secret_expires_at"] = 0
    return 201, payload


def _sign_access_token(user: dict, client_id: str, grant_id: str, scope: str, issuer: str) -> str:
    from jose import jwt

    now = _now()
    claims = {
        "typ": "mcp_access",
        "sub": user.get("username") or "",
        "username": user.get("username") or "",
        "uid": user.get("id"),
        "cid": client_id,
        "gid": grant_id,
        "scope": scope,
        "jti": secrets.token_hex(16),
        "iat": now,
        "exp": now + timedelta(seconds=ACCESS_TOKEN_TTL_SECONDS),
        "aud": f"{issuer}/api/mcp",
        "iss": issuer,
    }
    return jwt.encode(claims, _oauth_secret(), algorithm="HS256")


def _verify_access_token(token: str, issuer: str) -> dict | None:
    from jose import jwt

    try:
        claims = jwt.decode(
            token, _oauth_secret(), algorithms=["HS256"],
            audience=f"{issuer}/api/mcp", issuer=issuer,
            options={"require": ["exp", "sub", "gid", "cid"]},
        )
    except Exception:
        return None
    if claims.get("typ") != "mcp_access":
        return None
    return claims


async def list_grants(user_id) -> list:
    await ensure_tables()
    async with _DB() as db:
        rows = await db.fetchall("SELECT * FROM mcp_oauth_grants WHERE user_id=? ORDER BY created_at DESC LIMIT 100", [user_id])
    return [
        {
            "id": r.get("id"), "client_id": r.get("client_id"), "client_name": r.get("client_name"),
            "scopes": _normalize_scopes(r.get("scope") or ""), "created_at": r.get("created_at"),
            "last_used_at": r.get("last_used_at"), "revoked": bool(r.get("revoked_at")),
        }
        for r in rows
    ]


async def revoke_grant(user_id, grant_id) -> bool:
    await ensure_tables()
    async with _DB() as db:
        await db.execute(
            "UPDATE mcp_oauth_grants SET revoked_at=? WHERE id=? AND user_id=? AND (revoked_at IS NULL OR revoked_at='')",
            [_ts(), grant_id, user_id],
        )
        await db.commit()
        row = await db.fetchone("SELECT revoked_at FROM mcp_oauth_grants WHERE id=? AND user_id=?", [grant_id, user_id])
    return bool(row and row.get("revoked_at"))


async def _session_user(request) -> dict | None:
    token = request.cookies.get("token")
    if not token:
        return None
    try:
        from auth import get_current_user_raw

        return await get_current_user_raw(token)
    except Exception:
        return None


def _consent_html(params: dict, requested_scopes: list, error: str = "") -> str:
    rows = "\n".join(
        f"""<label class="scope"><input type="checkbox" name="scope" value="{s}" checked />
        <span><b>{SCOPE_LABELS[s][0]}</b><small>{SCOPE_LABELS[s][1]}</small></span></label>"""
        for s in requested_scopes
    )
    hidden = "\n".join(
        f'<input type="hidden" name="{k}" value="{v}">' for k, v in params.items() if v is not None
    )
    esc_error = f'<p class="err">{error}</p>' if error else ""
    return f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/><title>Connect MCP client — OpenTrack</title>
<style>body{{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0a0c11;color:#f5f6fa;display:grid;place-items:center;min-height:100vh;padding:20px}}
.card{{width:min(440px,100%);background:#12141c;border:1px solid #262b3a;border-radius:24px;padding:28px;box-shadow:0 30px 80px rgba(0,0,0,.5)}}
.badge{{display:inline-block;padding:5px 11px;border-radius:999px;background:linear-gradient(90deg,#ef4444,#f97316,#f59e0b);color:#fff;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}}
h1{{font-size:22px;margin:14px 0 6px}}p{{color:#a7adbb;line-height:1.6;font-size:14px}}
.scope{{display:flex;gap:12px;align-items:flex-start;background:#171a24;border:1px solid #262b3a;border-radius:14px;padding:12px 14px;margin:10px 0;cursor:pointer}}
.scope small{{display:block;color:#8b93a5;margin-top:2px}}.err{{color:#fb7185}}
button{{flex:1;border:0;border-radius:14px;padding:13px;font-size:14px;font-weight:800;cursor:pointer}}
.allow{{background:linear-gradient(90deg,#ef4444,#f97316);color:#fff}}.deny{{background:#1d2130;color:#d6dae3;border:1px solid #2c3247!important}}
.row{{display:flex;gap:10px;margin-top:18px}}</style></head><body>
<form class="card" method="post" action="/oauth/authorize">{hidden}
<span class="badge">OpenTrack MCP</span>
<h1>Allow {params.get('client_name') or 'this MCP client'}?</h1>
<p>It will be able to act on <b>your</b> Storage &amp; Websites workspace only. You can revoke it any time in Settings → MCP &amp; AI integrations.</p>
{esc_error}{rows}
<div class="row"><button class="deny" type="submit" name="action" value="deny">Deny</button>
<button class="allow" type="submit" name="action" value="approve">Allow access</button></div>
</form></body></html>"""


async def _validate_authorize_params(params: dict) -> tuple[dict | None, str]:
    """Validate an authorize request; returns (client, error)."""
    if (params.get("response_type") or "code") != "code":
        return None, "unsupported_response_type: response_type must be 'code'."
    client_id = params.get("client_id") or ""
    client = await _get_client(client_id) if client_id else None
    if not client:
        return None, "invalid_client: unknown client_id."
    redirect_uri = params.get("redirect_uri") or ""
    try:
        registered = json.loads(client.get("redirect_uris") or "[]")
    except Exception:
        registered = []
    if redirect_uri not in registered:
        return None, "invalid_redirect_uri: redirect_uri is not registered for this client."
    if (params.get("code_challenge_method") or "") != "S256":
        return None, "invalid_request: code_challenge_method=S256 is required."
    challenge = params.get("code_challenge") or ""
    if not re.fullmatch(r"[A-Za-z0-9\-._~]{43,128}", challenge or ""):
        return None, "invalid_request: invalid code_challenge."
    return client, ""


async def authorize_page(request):
    params = dict(request.query_params)
    client, error = await _validate_authorize_params(params)
    if error:
        return HTMLResponse(_consent_html(params, SCOPES, error=error.replace("_", " ")), status_code=400)
    user = await _session_user(request)
    if not user:
        return RedirectResponse(f"/login?next={quote(str(request.url), safe='')}")
    requested = _normalize_scopes(params.get("scope") or "")
    form_params = {
        "client_id": params.get("client_id", ""), "redirect_uri": params.get("redirect_uri", ""),
        "code_challenge": params.get("code_challenge", ""), "code_challenge_method": "S256",
        "state": params.get("state", ""), "client_name": client.get("client_name") or "MCP client",
    }
    return HTMLResponse(_consent_html(form_params, requested))


async def authorize_consent(request):
    body, multi = await _read_form(request)
    params = {k: v for k, v in body.items() if k not in ("scope", "action")}
    client, error = await _validate_authorize_params({**params, "response_type": "code"})
    issuer = issuer_for(request)
    redirect_uri = params.get("redirect_uri") or ""
    state = params.get("state") or ""

    def _redirect(qs: str):
        sep = "&" if "?" in redirect_uri else "?"
        return RedirectResponse(f"{redirect_uri}{sep}{qs}")

    if error or not client:
        return HTMLResponse(_consent_html(params, SCOPES, error=(error or "invalid client").replace("_", " ")), status_code=400)
    user = await _session_user(request)
    if not user:
        return RedirectResponse(f"/login?next={quote(str(request.url), safe='')}")
    if (body.get("action") or "") != "approve":
        qs = "error=access_denied" + (f"&state={quote(state)}" if state else "")
        return _redirect(qs)
    selected = multi.get("scope") or []
    scope_str = " ".join(_normalize_scopes(list(selected) if selected else _normalize_scopes(params.get("scope") or "")))
    await ensure_tables()
    code = "ot_code_" + secrets.token_urlsafe(32)
    async with _DB() as db:
        await db.execute(
            "INSERT INTO mcp_oauth_codes (code_hash, client_id, user_id, username, redirect_uri, code_challenge, scope, expires_at, used, created_at) VALUES (?,?,?,?,?,?,?,?,0,?)",
            [_sha256(code), params.get("client_id"), user["id"], user.get("username") or "", redirect_uri,
             params.get("code_challenge") or "", scope_str, _ts(_now() + AUTH_CODE_TTL), _ts()],
        )
        await db.commit()
    qs = f"code={quote(code)}&iss={quote(issuer)}" + (f"&state={quote(state)}" if state else "")
    return _redirect(qs)


async def token_endpoint(request):
    body, _multi = await _read_form(request)
    grant_type = body.get("grant_type") or ""
    client_id, secret_ = _parse_client_auth(request, body)
    issuer = issuer_for(request)
    await ensure_tables()

    def err(code: str, desc: str, status: int = 400):
        return JSONResponse({"error": code, "error_description": desc}, status_code=status)

    if grant_type == "authorization_code":
        code = body.get("code") or ""
        async with _DB() as db:
            row = await db.fetchone("SELECT * FROM mcp_oauth_codes WHERE code_hash=?", [_sha256(code)])
        if not row or row.get("used"):
            return err("invalid_grant", "Authorization code is invalid or already used.")
        if (_parse_ts(row.get("expires_at")) or _now()) < _now():
            return err("invalid_grant", "Authorization code has expired.")
        if client_id and client_id != row.get("client_id"):
            return err("invalid_client", "client_id does not match the authorization code.", 401)
        client = await _get_client(row.get("client_id") or "")
        if not client or not _client_secret_ok(client, secret_):
            return err("invalid_client", "Client authentication failed.", 401)
        if (body.get("redirect_uri") or row.get("redirect_uri")) != row.get("redirect_uri"):
            return err("invalid_grant", "redirect_uri does not match.")
        verifier = body.get("code_verifier") or ""
        if not re.fullmatch(r"[A-Za-z0-9\-._~]{43,128}", verifier or ""):
            return err("invalid_request", "code_verifier is required (PKCE).")
        if not hmac.compare_digest(_b64url_sha256(verifier), row.get("code_challenge") or ""):
            return err("invalid_grant", "PKCE verification failed.")
        user = await _user_by_id(row.get("user_id"))
        if not user:
            return err("invalid_grant", "User no longer exists.")
        async with _DB() as db:
            await db.execute("UPDATE mcp_oauth_codes SET used=1 WHERE code_hash=?", [_sha256(code)])
            await db.commit()
        grant_id = "grant_" + secrets.token_urlsafe(16)
        refresh = "ot_refresh_" + secrets.token_urlsafe(32)
        scope_str = " ".join(_normalize_scopes(row.get("scope") or ""))
        async with _DB() as db:
            await db.execute(
                "INSERT INTO mcp_oauth_grants (id, client_id, client_name, user_id, username, scope, refresh_hash, prev_refresh_hash, refresh_expires_at, created_at, last_used_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                [grant_id, client["client_id"], client.get("client_name") or "", user["id"], user.get("username") or "",
                 scope_str, _sha256(refresh), "", _ts(_now() + REFRESH_TOKEN_TTL), _ts(), _ts()],
            )
            await db.commit()
        access = _sign_access_token(user, client["client_id"], grant_id, scope_str, issuer)
        return JSONResponse({
            "access_token": access, "token_type": "Bearer", "expires_in": ACCESS_TOKEN_TTL_SECONDS,
            "refresh_token": refresh, "scope": scope_str,
        })

    if grant_type == "refresh_token":
        presented = _sha256(body.get("refresh_token") or "")
        async with _DB() as db:
            grant = await db.fetchone("SELECT * FROM mcp_oauth_grants WHERE refresh_hash=?", [presented])
            stale = None
            if not grant:
                stale = await db.fetchone("SELECT * FROM mcp_oauth_grants WHERE prev_refresh_hash=?", [presented])
        if stale and not stale.get("revoked_at"):
            # Refresh-token reuse: revoke the whole grant (theft detection).
            async with _DB() as db:
                await db.execute("UPDATE mcp_oauth_grants SET revoked_at=? WHERE id=?", [_ts(), stale.get("id")])
                await db.commit()
            return err("invalid_grant", "Refresh token reuse detected; connection revoked.")
        if not grant or grant.get("revoked_at"):
            return err("invalid_grant", "Refresh token is invalid or revoked.")
        if (_parse_ts(grant.get("refresh_expires_at")) or _now()) < _now():
            return err("invalid_grant", "Refresh token has expired.")
        client = await _get_client(grant.get("client_id") or "")
        if not client or (client_id and client_id != grant.get("client_id")) or not _client_secret_ok(client, secret_):
            return err("invalid_client", "Client authentication failed.", 401)
        user = await _user_by_id(grant.get("user_id"))
        if not user:
            return err("invalid_grant", "User no longer exists.")
        new_refresh = "ot_refresh_" + secrets.token_urlsafe(32)
        async with _DB() as db:
            await db.execute(
                "UPDATE mcp_oauth_grants SET prev_refresh_hash=?, refresh_hash=?, refresh_expires_at=?, last_used_at=? WHERE id=?",
                [presented, _sha256(new_refresh), _ts(_now() + REFRESH_TOKEN_TTL), _ts(), grant.get("id")],
            )
            await db.commit()
        access = _sign_access_token(user, grant.get("client_id") or "", grant.get("id") or "", grant.get("scope") or "", issuer)
        return JSONResponse({
            "access_token": access, "token_type": "Bearer", "expires_in": ACCESS_TOKEN_TTL_SECONDS,
            "refresh_token": new_refresh, "scope": grant.get("scope") or "",
        })

    return err("unsupported_grant_type", "grant_type must be authorization_code or refresh_token.")


async def revoke_endpoint(request):
    body, _multi = await _read_form(request)
    token_value = body.get("token") or ""
    await ensure_tables()
    gid = None
    async with _DB() as db:
        row = await db.fetchone("SELECT id FROM mcp_oauth_grants WHERE refresh_hash=?", [_sha256(token_value)])
        if row:
            gid = row.get("id")
    if not gid and token_value.count(".") == 2:
        try:
            from jose import jwt as _jwt

            claims = _jwt.get_unverified_claims(token_value)
            gid = claims.get("gid")
        except Exception:
            gid = None
    if gid:
        async with _DB() as db:
            await db.execute("UPDATE mcp_oauth_grants SET revoked_at=? WHERE id=? AND (revoked_at IS NULL OR revoked_at='')", [_ts(), gid])
            await db.commit()
    return Response(status_code=200)


# ── MCP authentication ────────────────────────────────────────────────────────

def _unauthorized(issuer: str, description: str = "Authentication is required."):
    desc = description.replace('"', "'").replace("\\", "'")
    return JSONResponse(
        {"error": "invalid_token", "error_description": desc},
        status_code=401,
        headers={
            "WWW-Authenticate": (
                f'Bearer realm="opentrack-mcp", resource_metadata="{issuer}/.well-known/oauth-protected-resource", '
                f'error="invalid_token", error_description="{desc}"'
            ),
            "Cache-Control": "no-store",
        },
    )


def _bearer(request) -> str:
    header = request.headers.get("authorization") or ""
    match = re.match(r"^Bearer\s+(.+)$", header, re.I)
    if match:
        return match.group(1).strip()
    return (request.headers.get("x-mcp-token") or "").strip()


async def resolve_auth(request):
    """Returns (context, None) or (None, 401-Response)."""
    issuer = issuer_for(request)
    await ensure_tables()
    token = _bearer(request)

    if token:
        # 1) Legacy static token.
        expected = (os.getenv("MCP_AUTH_TOKEN") or "").strip()
        if expected and hmac.compare_digest(token, expected):
            username = (os.getenv("MCP_USERNAME") or "").strip()
            user = await _user_by_username(username) if username else None
            if user:
                return {"kind": "static", "user": _public_user(user), "scopes": set(SCOPES),
                        "actor": "static MCP token", "token_id": None, "grant_id": None}, None
            return None, _unauthorized(issuer, "Static token set but MCP_USERNAME is not configured.")

        # 2) OAuth access token (JWT).
        if token.count(".") == 2:
            claims = _verify_access_token(token, issuer)
            if not claims:
                return None, _unauthorized(issuer, "Access token is invalid or has expired.")
            async with _DB() as db:
                grant = await db.fetchone("SELECT * FROM mcp_oauth_grants WHERE id=?", [claims.get("gid")])
            if not grant or grant.get("revoked_at") or grant.get("username") != claims.get("sub") or grant.get("client_id") != claims.get("cid"):
                return None, _unauthorized(issuer, "This connection has been revoked. Reconnect from your MCP client.")
            grant_scopes = set(_normalize_scopes(grant.get("scope") or ""))
            token_scopes = set(_normalize_scopes(claims.get("scope") or ""))
            # Intersection, but never empty-scope a valid grant by accident:
            effective = grant_scopes & token_scopes if token_scopes else grant_scopes
            user = await _user_by_id(claims.get("uid") or grant.get("user_id"))
            if not user:
                return None, _unauthorized(issuer, "User no longer exists.")
            async with _DB() as db:
                await db.execute("UPDATE mcp_oauth_grants SET last_used_at=? WHERE id=?", [_ts(), grant.get("id")])
                await db.commit()
            return {"kind": "oauth", "user": _public_user(user), "scopes": effective,
                    "actor": f'{grant.get("client_name") or "OAuth client"} ({grant.get("client_id")})',
                    "token_id": None, "grant_id": grant.get("id")}, None

        # 3) Personal access token.
        if token.startswith("ot_pat_"):
            async with _DB() as db:
                record = await db.fetchone("SELECT * FROM mcp_api_tokens WHERE token_hash=?", [_sha256(token)])
            if not record or record.get("revoked_at"):
                return None, _unauthorized(issuer, "This API token is invalid or has been revoked.")
            user = await _user_by_id(record.get("user_id"))
            if not user:
                return None, _unauthorized(issuer, "User no longer exists.")
            async with _DB() as db:
                await db.execute("UPDATE mcp_api_tokens SET last_used_at=? WHERE id=?", [_ts(), record.get("id")])
                await db.commit()
            return {"kind": "api_token", "user": _public_user(user), "scopes": set(_normalize_scopes(record.get("scope") or "")),
                    "actor": f'API token "{record.get("name") or "token"}"', "token_id": record.get("id"), "grant_id": None}, None

        return None, _unauthorized(issuer, "Unrecognized access token.")

    # 4) OpenTrack session cookie.
    user = await _session_user(request)
    if user:
        return {"kind": "session", "user": _public_user(user), "scopes": set(SCOPES),
                "actor": "OpenTrack session", "token_id": None, "grant_id": None}, None
    return None, _unauthorized(issuer)


# ── Tasks ─────────────────────────────────────────────────────────────────────

def _task_view(row: dict) -> dict:
    try:
        comments = json.loads(row.get("comments") or "[]")
    except Exception:
        comments = []
    return {
        "id": row.get("id"), "title": row.get("title"), "description": row.get("description") or "",
        "status": row.get("status") or "todo", "priority": row.get("priority") or "medium",
        "category": row.get("category") or "", "assignee": row.get("assignee") or "",
        "due_date": row.get("due_date") or "", "reminder": row.get("reminder") or "",
        "comments": comments, "created_at": row.get("created_at"), "updated_at": row.get("updated_at"),
    }


async def _list_tasks(user_id) -> list:
    await ensure_tables()
    async with _DB() as db:
        rows = await db.fetchall("SELECT * FROM workspace_tasks WHERE user_id=? ORDER BY id DESC LIMIT 200", [user_id])
    return [_task_view(r) for r in rows]


async def _get_task(user_id, task_id) -> dict | None:
    await ensure_tables()
    async with _DB() as db:
        row = await db.fetchone("SELECT * FROM workspace_tasks WHERE id=? AND user_id=?", [task_id, user_id])
    return _task_view(row) if row else None


# ── Tools ─────────────────────────────────────────────────────────────────────

def _schema(properties: dict, required: list | None = None) -> dict:
    return {"type": "object", "properties": properties, **({"required": required} if required else {})}


_STR = {"type": "string"}
TOOLS = [
    {"name": "list_files", "title": "List files", "scope": "files:read",
     "description": "List files and folders under a path (relative to your workspace root). Set recursive=true to list everything beneath the folder.",
     "inputSchema": _schema({"path": {**_STR, "description": "Folder path relative to the workspace root. Omit for the root."},
                              "recursive": {"type": "boolean", "description": "List all nested files instead of only direct children."}})},
    {"name": "search_files", "title": "Search files", "scope": "files:read",
     "description": "Search for files by name (case-insensitive) under a folder.",
     "inputSchema": _schema({"query": {**_STR, "description": "Text to match against the file name."},
                              "path": {**_STR, "description": "Folder to search in, relative to the workspace root."}}, ["query"])},
    {"name": "read_file", "title": "Read / check file", "scope": "files:read",
     "description": "Read a file's content and metadata. Text is returned as-is; binary files are returned base64-encoded. Large reads are truncated.",
     "inputSchema": _schema({"path": {**_STR, "description": "File path relative to the workspace root."},
                              "maxBytes": {"type": "number", "description": "Maximum bytes to read. Defaults to 2 MB (hard cap 5 MB)."}}, ["path"])},
    {"name": "file_info", "title": "File info", "scope": "files:read",
     "description": "Get size, content type, last-modified and public link for a file.",
     "inputSchema": _schema({"path": _STR}, ["path"])},
    {"name": "get_file_link", "title": "Get file link", "scope": "files:read",
     "description": "Return the public URL for a file path (published websites are public; other files return their download link).",
     "inputSchema": _schema({"path": _STR}, ["path"])},
    {"name": "list_websites", "title": "List websites", "scope": "files:read",
     "description": "List published websites and standalone pages under websites/, with their public URLs.",
     "inputSchema": _schema({})},
    {"name": "upload_file", "title": "Upload file", "scope": "files:write",
     "description": "Upload a file and return its public link. Provide content as text, or base64 with encoding='base64'. Max 2.5 MB. Overwrites existing files.",
     "inputSchema": _schema({"path": {**_STR, "description": "Destination path, e.g. 'websites/mysite/index.html'."},
                              "content": {**_STR, "description": "File content (text or base64)."},
                              "encoding": {"type": "string", "enum": ["utf8", "base64"], "description": "Defaults to utf8."},
                              "contentType": {**_STR, "description": "Override the detected content type."}}, ["path", "content"])},
    {"name": "create_folder", "title": "Create folder", "scope": "files:write",
     "description": "Create an (empty) folder at the given path.",
     "inputSchema": _schema({"path": _STR}, ["path"])},
    {"name": "create_website", "title": "Create website", "scope": "files:write",
     "description": "Create a new website under websites/<name>/ with a starter index.html and return its public URL.",
     "inputSchema": _schema({"name": _STR, "title": _STR}, ["name"])},
    {"name": "move_file", "title": "Move / rename file", "scope": "files:write",
     "description": "Move or rename a file (or folder) from one path to another.",
     "inputSchema": _schema({"from": _STR, "to": _STR}, ["from", "to"])},
    {"name": "delete_file", "title": "Delete file or folder", "scope": "files:write",
     "description": "Delete a file, or recursively delete a folder when recursive=true.",
     "inputSchema": _schema({"path": _STR, "recursive": {"type": "boolean", "description": "Delete every object under the folder. Defaults to false."}}, ["path"])},
    {"name": "list_tasks", "title": "List tasks", "scope": "tasks:read",
     "description": "List your tasks.", "inputSchema": _schema({})},
    {"name": "create_task", "title": "Create task", "scope": "tasks:write",
     "description": "Create a task with an optional description, due date, priority and category.",
     "inputSchema": _schema({"title": _STR, "description": _STR,
                              "due_date": {**_STR, "description": "ISO date, e.g. 2026-01-31"},
                              "priority": {"type": "string", "enum": ["low", "medium", "high"]},
                              "category": _STR, "assignee": _STR, "reminder": _STR}, ["title"])},
    {"name": "update_task", "title": "Update task", "scope": "tasks:write",
     "description": "Update a task's status and/or add a comment.",
     "inputSchema": _schema({"id": {"type": "number"}, "status": {"type": "string", "enum": ["todo", "in_progress", "done"]},
                              "comment": _STR}, ["id"])},
    {"name": "complete_task", "title": "Complete task", "scope": "tasks:write",
     "description": "Mark a task as done.", "inputSchema": _schema({"id": {"type": "number"}}, ["id"])},
    {"name": "delete_task", "title": "Delete task", "scope": "tasks:write",
     "description": "Delete a task.", "inputSchema": _schema({"id": {"type": "number"}}, ["id"])},
]


def _ok(data) -> dict:
    return {"content": [{"type": "text", "text": data if isinstance(data, str) else json.dumps(data, indent=2, default=str)}]}


def _fail(message: str) -> dict:
    return {"isError": True, "content": [{"type": "text", "text": f"Error: {message}"}]}


class _Workspace:
    def __init__(self, ctx: dict, issuer: str):
        self.ctx = ctx
        self.issuer = issuer
        self.root = _safe_rel(ctx["user"].get("username") or "") or str(ctx["user"].get("id"))

    def resolve(self, p: str = "") -> tuple[str, str]:
        clean = _safe_rel(p)
        if clean == self.root or clean.startswith(self.root + "/"):
            key = clean
        elif clean:
            key = f"{self.root}/{clean}"
        else:
            key = self.root
        rel = key[len(self.root) + 1:] if key.startswith(self.root + "/") else ""
        return key, rel

    def url(self, key: str, rel: str) -> str:
        if rel.startswith("websites/"):
            return f"{self.issuer}/{quote(key, safe='/')}"
        return f"{self.issuer}/api/storage/download?path={quote(rel, safe='/')}"


async def _call_tool(ctx: dict, name: str, args: dict, issuer: str) -> dict:
    ws = _Workspace(ctx, issuer)
    user_id = ctx["user"].get("id")
    args = args or {}
    try:
        if name == "list_files":
            key, rel = ws.resolve(args.get("path") or "")
            if args.get("recursive"):
                files = objstore.list_all(key, max_keys=5000)
                return _ok({"path": rel, "files": [
                    {"name": f["name"], "path": ws.resolve(f["path"])[1], "key": f["path"],
                     "size": f["size"], "lastModified": f["last_modified"], "url": ws.url(f["path"], ws.resolve(f["path"])[1])}
                    for f in files]})
            listing = objstore.list_objects(key)
            items = []
            for folder in listing["folders"]:
                _, frel = ws.resolve(folder["path"])
                items.append({"name": folder["name"], "path": frel, "type": "folder"})
            for file_ in listing["files"]:
                _, frel = ws.resolve(file_["path"])
                items.append({"name": file_["name"], "path": frel, "type": "file", "key": file_["path"],
                              "size": file_["size"], "lastModified": file_["last_modified"],
                              "url": ws.url(file_["path"], frel)})
            return _ok({"path": rel, "items": items})

        if name == "search_files":
            key, rel = ws.resolve(args.get("path") or "")
            needle = str(args.get("query") or "").lower()
            files = objstore.list_all(key, max_keys=5000)
            matches = [f for f in files if needle in f["name"].lower()]
            return _ok({"query": args.get("query"), "path": rel, "count": len(matches), "files": [
                {"name": f["name"], "path": ws.resolve(f["path"])[1], "key": f["path"], "size": f["size"],
                 "url": ws.url(f["path"], ws.resolve(f["path"])[1])} for f in matches]})

        if name == "read_file":
            if not args.get("path"):
                return _fail("`path` is required.")
            key, rel = ws.resolve(args["path"])
            meta = objstore.stat(key)
            if not meta:
                return _fail("File not found.")
            limit = int(args.get("maxBytes") or MAX_READ_BYTES)
            limit = max(1, min(limit, HARD_READ_CAP))
            data = objstore.get(key) or b""
            truncated = len(data) > limit
            chunk = data[:limit]
            content_type = meta.get("content_type") or "application/octet-stream"
            is_text = content_type.startswith("text/") or bool(re.search(r"json|xml|javascript|ecmascript|svg", content_type, re.I))
            return _ok({"path": rel, "key": key, "url": ws.url(key, rel), "size": meta.get("size"),
                        "contentType": content_type, "truncated": truncated,
                        "encoding": "utf8" if is_text else "base64",
                        "content": chunk.decode("utf-8", errors="replace") if is_text else base64.b64encode(chunk).decode()})

        if name == "file_info":
            if not args.get("path"):
                return _fail("`path` is required.")
            key, rel = ws.resolve(args["path"])
            meta = objstore.stat(key)
            if not meta:
                return _fail("File not found.")
            return _ok({"path": rel, "key": key, "size": meta.get("size"), "contentType": meta.get("content_type"),
                        "lastModified": meta.get("last_modified"), "url": ws.url(key, rel)})

        if name == "get_file_link":
            if not args.get("path"):
                return _fail("`path` is required.")
            key, rel = ws.resolve(args["path"])
            return _ok({"path": rel, "key": key, "url": ws.url(key, rel)})

        if name == "list_websites":
            prefix = f"{ws.root}/websites"
            objects = objstore.list_all(prefix, max_keys=10000)
            sites: dict[str, dict] = {}
            for obj in objects:
                rel = obj["path"][len(prefix) + 1:] if obj["path"].startswith(prefix + "/") else obj["path"]
                if "/" not in rel:
                    if rel.lower().endswith((".html", ".htm")):
                        sites[rel] = {"name": rel.rsplit(".", 1)[0], "path": f"websites/{rel}", "kind": "page",
                                      "hasIndex": True, "files": 1, "size": obj["size"],
                                      "url": f"{issuer}/{quote(obj['path'], safe='/')}"}
                    continue
                folder = rel.split("/", 1)[0]
                site = sites.setdefault(folder, {"name": folder, "path": f"websites/{folder}", "kind": "site",
                                                  "hasIndex": False, "files": 0, "size": 0, "url": None})
                site["files"] += 1
                site["size"] += obj["size"]
                if "/" not in rel[len(folder) + 1:] and rel.lower().endswith(("index.html", "index.htm")):
                    site["hasIndex"] = True
                    site["url"] = f"{issuer}/{quote(prefix + '/' + folder, safe='/')}/"
            return _ok({"sites": list(sites.values())})

        if name == "upload_file":
            if not args.get("path"):
                return _fail("`path` is required.")
            if args.get("content") is None:
                return _fail("`content` is required.")
            key, rel = ws.resolve(args["path"])
            if not rel or rel.endswith("/"):
                return _fail("`path` must point to a file.")
            content = args["content"]
            body = base64.b64decode(content) if args.get("encoding") == "base64" else str(content).encode()
            if len(body) > MAX_UPLOAD_BYTES:
                return _fail(f"File is too large ({len(body)} bytes). Maximum upload through MCP is {MAX_UPLOAD_BYTES} bytes.")
            content_type = args.get("contentType") or None
            objstore.put(key, body, content_type=content_type)
            return _ok({"uploaded": True, "path": rel, "key": key, "url": ws.url(key, rel),
                        "size": len(body), "contentType": content_type or objstore._content_type(key)})

        if name == "create_folder":
            key, rel = ws.resolve(args.get("path") or "")
            if not rel:
                return _fail("A folder name is required.")
            objstore.make_folder(key)
            return _ok({"created": True, "path": rel})

        if name == "create_website":
            raw = _safe_rel(args.get("name") or "").split("/")[0].strip().strip(".")
            if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", raw or ""):
                return _fail("Use letters, numbers, dashes or underscores for the site name.")
            title = str(args.get("title") or raw)[:80]
            html = (f"<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"/>"
                    f"<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"/><title>{title}</title>"
                    f"<style>body{{font-family:system-ui,sans-serif;background:#0a0c11;color:#f5f6fa;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center}}"
                    f"h1{{font-size:clamp(2rem,6vw,3.5rem)}}p{{color:#a7adbb}}</style></head>"
                    f"<body><main><h1>{title}</h1><p>Published with OpenTrack · OpenHTML</p></main></body></html>")
            key = f"{ws.root}/websites/{raw}/index.html"
            objstore.put(key, html.encode(), content_type="text/html; charset=utf-8", cache_control="public, max-age=60")
            return _ok({"created": True, "name": raw, "path": f"websites/{raw}",
                        "url": f"{issuer}/{quote(ws.root + '/websites/' + raw, safe='/')}/"})

        if name == "move_file":
            if not args.get("from") or not args.get("to"):
                return _fail("`from` and `to` are required.")
            src, srel = ws.resolve(args["from"])
            dst, drel = ws.resolve(args["to"])
            if not srel or not drel:
                return _fail("Cannot move the workspace root.")
            if objstore.stat(src):
                objstore.move_object(src, dst)
            else:
                objects = objstore.list_all(src, max_keys=10000)
                if not objects:
                    return _fail("Source not found.")
                for obj in objects:
                    suffix = obj["path"][len(src):].lstrip("/")
                    objstore.copy_object(obj["path"], f"{dst}/{suffix}" if suffix else dst)
                objstore.delete_prefix(src)
            return _ok({"moved": True, "from": srel, "to": drel, "url": ws.url(dst, drel)})

        if name == "delete_file":
            if not args.get("path"):
                return _fail("`path` is required.")
            key, rel = ws.resolve(args["path"])
            if not rel:
                return _fail("A path is required.")
            if objstore.stat(key):
                objstore.delete(key)
                return _ok({"deleted": True, "path": rel})
            if args.get("recursive"):
                objects = objstore.list_all(key, max_keys=10000)
                removed = objstore.delete_prefix(key)
                return _ok({"deleted": True, "path": rel, "objects": removed or len(objects)})
            return _fail("Path is a folder — pass recursive=true to delete it.")

        if name == "list_tasks":
            return _ok(await _list_tasks(user_id))

        if name == "create_task":
            title = str(args.get("title") or "").strip()
            if not title:
                return _fail("`title` is required.")
            await ensure_tables()
            async with _DB() as db:
                await db.execute(
                    "INSERT INTO workspace_tasks (user_id, title, description, status, priority, category, assignee, due_date, reminder, comments, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                    [user_id, title, args.get("description") or "", "todo",
                     args.get("priority") or "medium", args.get("category") or "", args.get("assignee") or "",
                     args.get("due_date") or "", args.get("reminder") or "", "[]", _ts(), _ts()],
                )
                await db.commit()
                row = await db.fetchone("SELECT * FROM workspace_tasks WHERE user_id=? ORDER BY id DESC LIMIT 1", [user_id])
            return _ok(_task_view(row))

        if name in ("update_task", "complete_task"):
            task = await _get_task(user_id, args.get("id"))
            if not task:
                return _fail("Task not found.")
            status = "done" if name == "complete_task" else (args.get("status") or task["status"])
            comments = list(task.get("comments") or [])
            if args.get("comment"):
                comments.append({"author": ctx["user"].get("username"), "text": str(args["comment"]), "at": _ts()})
            async with _DB() as db:
                await db.execute(
                    "UPDATE workspace_tasks SET status=?, comments=?, updated_at=? WHERE id=? AND user_id=?",
                    [status, json.dumps(comments), _ts(), args.get("id"), user_id],
                )
                await db.commit()
            return _ok(await _get_task(user_id, args.get("id")))

        if name == "delete_task":
            await ensure_tables()
            async with _DB() as db:
                await db.execute("DELETE FROM workspace_tasks WHERE id=? AND user_id=?", [args.get("id"), user_id])
                await db.commit()
            return _ok({"deleted": True})

        return _fail(f"Unknown tool: {name}")
    except Exception as e:
        return _fail(str(e))


# ── JSON-RPC / MCP protocol ───────────────────────────────────────────────────

def _visible_tools(ctx: dict) -> list:
    return [t for t in TOOLS if t["scope"] in ctx["scopes"] or ctx["kind"] in ("static", "session")]


async def handle_rpc(payload, ctx: dict, issuer: str):
    """Handle one JSON-RPC message. Returns a response dict, or None for notifications."""
    if not isinstance(payload, dict) or payload.get("jsonrpc") != "2.0" or not payload.get("method"):
        return {"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Invalid Request"}}
    method = payload.get("method")
    msg_id = payload.get("id")
    params = payload.get("params") or {}

    if method.startswith("notifications/"):
        return None

    def result(data):
        return {"jsonrpc": "2.0", "id": msg_id, "result": data}

    def error(code, message):
        return {"jsonrpc": "2.0", "id": msg_id, "error": {"code": code, "message": message}}

    try:
        if method == "initialize":
            requested = params.get("protocolVersion") or ""
            version = requested if requested in SUPPORTED_PROTOCOLS else SUPPORTED_PROTOCOLS[0]
            return result({
                "protocolVersion": version,
                "capabilities": {"tools": {"listChanged": False}, "resources": {"listChanged": False}},
                "serverInfo": {"name": "openhtml", "title": "OpenTrack OpenHTML MCP", "version": _SERVER_VERSION},
                "instructions": (
                    f"OpenHTML MCP server — connected as {ctx.get('actor')}. "
                    f"Files are scoped to your OpenTrack workspace root (bucket prefix: {ctx['user'].get('username')}/). "
                    "All tool paths are relative to that workspace root (e.g. 'websites/mysite/index.html'). "
                    "Call list_files first to see what exists. Published websites get a public URL at /<username>/websites/<site>/."
                ),
            })
        if method == "ping":
            return result({})
        if method == "tools/list":
            return result({"tools": [
                {"name": t["name"], "title": t["title"], "description": t["description"], "inputSchema": t["inputSchema"]}
                for t in _visible_tools(ctx)
            ]})
        if method == "tools/call":
            tool_name = params.get("name") or ""
            tool = next((t for t in TOOLS if t["name"] == tool_name), None)
            if not tool:
                return error(-32602, f"Unknown tool: {tool_name}")
            if tool["scope"] not in ctx["scopes"] and ctx["kind"] not in ("static", "session"):
                return result(_fail(f"Insufficient scope: this client needs '{tool['scope']}'."))
            return result(await _call_tool(ctx, tool_name, params.get("arguments") or {}, issuer))
        if method == "resources/list":
            return result({"resources": [{
                "uri": "opentrack://workspace",
                "name": f"{ctx['user'].get('username')} workspace",
                "description": "OpenTrack bucket workspace info (files, websites, storage backend).",
                "mimeType": "application/json",
            }]})
        if method == "resources/templates/list":
            return result({"resourceTemplates": []})
        if method == "resources/read":
            if (params.get("uri") or "") != "opentrack://workspace":
                return error(-32002, "Resource not found.")
            stats = objstore.list_all(_safe_rel(ctx["user"].get("username") or "") or str(ctx["user"].get("id")), max_keys=10000)
            return result({"contents": [{
                "uri": "opentrack://workspace", "mimeType": "application/json",
                "text": json.dumps({
                    "owner": ctx["user"].get("username"), "actor": ctx.get("actor"),
                    "files": len(stats), "size": sum(s["size"] for s in stats),
                    "storage": objstore.describe(), "endpoint": f"{issuer}/api/mcp",
                }, indent=2),
            }]})
        if method == "prompts/list":
            return result({"prompts": []})
        if method == "prompts/get":
            return error(-32602, "No prompts on this server.")
        return error(-32601, f"Method not found: {method}")
    except Exception as e:
        return error(-32603, f"Internal error: {e}")


def tools_catalog() -> list:
    return [
        {"name": t["name"], "title": t["title"], "description": t["description"],
         "scope": t["scope"], "inputSchema": t["inputSchema"]}
        for t in TOOLS
    ]
