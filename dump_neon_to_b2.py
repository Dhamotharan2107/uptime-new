import json, os, sys
from datetime import datetime
from pathlib import Path

import asyncpg
import ssl
from b2sdk.v2 import InMemoryAccountInfo, B2Api
from b2sdk.v2.exception import NonExistentBucket

DATABASE_URL = "postgresql://neondb_owner:npg_y4PIWp2gmluk@ep-quiet-king-aq2oo0qw.c-8.us-east-1.aws.neon.tech/neondb"

BUCKET_FILE = Path(__file__).resolve().parent / "bucket.txt"
MONTH_NAMES = [
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december"
]


def read_bucket_config(path):
    config = {}
    lines = [l.strip() for l in open(path, "r", encoding="utf-8").readlines()]
    i = 0
    while i < len(lines):
        if ":" in lines[i]:
            parts = lines[i].split(":", 1)
            key = parts[0].strip()
            after_colon = parts[1].strip()
            if after_colon:
                config[key] = after_colon
            elif i + 1 < len(lines) and ":" not in lines[i + 1]:
                config[key] = lines[i + 1]
                i += 1
        i += 1
    return config


def try_json(v):
    if isinstance(v, (bytes, bytearray)):
        return v.hex()
    if isinstance(v, (datetime,)):  # dates/timestamps
        return v.isoformat()
    return v


async def dump_neon():
    conn = await asyncpg.connect(DATABASE_URL, ssl=ssl.create_default_context())
    try:
        tables = [
            r["table_name"] for r in await conn.fetch(
                "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name"
            )
        ]
        data = {}
        for table in tables:
            rows = await conn.fetch(f'SELECT * FROM "{table}"')
            rows = [dict(r) for r in rows]
            for row in rows:
                for k, v in row.items():
                    row[k] = try_conv(v)
            data[table] = rows
        return data
    finally:
        await conn.close()


def try_conv(v):
    if isinstance(v, (bytes, bytearray)):
        return v.hex()
    if isinstance(v, (datetime,)):
        return v.isoformat()
    return v


def upload_to_b2(json_bytes):
    key_id = os.getenv("B2_KEY_ID") or ""
    app_key = os.getenv("B2_APP_KEY") or ""
    bucket_name = os.getenv("B2_BUCKET") or ""
    if not key_id or not app_key:
        config = read_bucket_config(BUCKET_FILE)
        key_id = config.get("keyID", "")
        app_key = config.get("applicationKey", "")
        bucket_name = config.get("bucket_is", "")
    if not key_id or not app_key:
        return {"ok": False, "error": "Missing B2 credentials", "path": None}
    info = InMemoryAccountInfo()
    api = B2Api(info)
    api.authorize_account("production", key_id, app_key)
    try:
        bucket = api.get_bucket_by_name(bucket_name)
    except NonExistentBucket:
        buckets = list(api.list_buckets())
        if not buckets:
            return {"ok": False, "error": "No buckets found", "path": None}
        bucket = buckets[0]
    now = datetime.now()
    month_name = MONTH_NAMES[now.month - 1]
    date_str = now.strftime("%d-%m-%Y")
    prefix = os.getenv("B2_PATH_PREFIX", "opentrack").strip("/")
    b2_path = f"{prefix}/{month_name}/{date_str}/db.json"
    bucket.upload_bytes(json_bytes, b2_path)
    return {"ok": True, "path": b2_path, "bytes": len(json_bytes)}


if __name__ == "__main__":
    import asyncio
    data = asyncio.run(dump_neon())
    json_bytes = json.dumps(data, ensure_ascii=False, indent=2).encode("utf-8")
    print(f"Dumped {len(data)} tables, {len(json_bytes)} bytes")
    result = upload_to_b2(json_bytes)
    if not result.get("ok"):
        print("Upload failed:", result.get("error"), file=sys.stderr)
        sys.exit(1)
    print("Uploaded to:", result["path"], f"({result['bytes']} bytes)")