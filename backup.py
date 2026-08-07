import json, os, sys, sqlite3
from datetime import UTC, datetime
from pathlib import Path

BUCKET_FILE = Path(__file__).resolve().parent / "bucket.txt"
DB_PATH = os.getenv("DB_PATH", str(Path(__file__).resolve().parent / "uptime.db"))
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

def dump_db_to_json(db_path):
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
    tables = [row["name"] for row in cursor.fetchall()]
    data = {}
    for table in tables:
        cursor.execute(f"SELECT * FROM [{table}]")
        rows = [dict(row) for row in cursor.fetchall()]
        for row in rows:
            for k, v in row.items():
                if isinstance(v, bytes):
                    row[k] = v.hex()
        data[table] = rows
    conn.close()
    return data

def backup_to_b2():
    key_id = os.getenv("B2_KEY_ID") or ""
    app_key = os.getenv("B2_APP_KEY") or ""
    bucket_name = os.getenv("B2_BUCKET") or ""

    if not key_id or not app_key:
        config = read_bucket_config(BUCKET_FILE) if BUCKET_FILE.is_file() else {}
        key_id = config.get("keyID", "")
        app_key = config.get("applicationKey", "")
        bucket_name = config.get("bucket_is", "")

    if not key_id or not app_key:
        print("Missing B2 credentials (set B2_KEY_ID/B2_APP_KEY env vars or bucket.txt)", file=sys.stderr)
        return {"ok": False, "error": "Missing B2 credentials"}

    from b2sdk.v2 import InMemoryAccountInfo, B2Api
    from b2sdk.v2.exception import NonExistentBucket

    info = InMemoryAccountInfo()
    api = B2Api(info)
    api.authorize_account("production", key_id, app_key)

    try:
        bucket = api.get_bucket_by_name(bucket_name)
    except NonExistentBucket:
        buckets = list(api.list_buckets())
        if not buckets:
            print("No buckets found for this account", file=sys.stderr)
            return {"ok": False, "error": "No buckets found"}
        bucket = buckets[0]
        print(f"Using bucket: {bucket.name}")
    now = datetime.now(UTC)
    month_name = MONTH_NAMES[now.month - 1]
    date_str = now.strftime("%d-%m-%Y")
    prefix = os.getenv("B2_PATH_PREFIX", "opentrack").strip("/")
    b2_path = f"{prefix}/{month_name}/{date_str}/db.json"

    db_data = dump_db_to_json(DB_PATH)
    json_bytes = json.dumps(db_data, default=str, ensure_ascii=False, indent=2).encode("utf-8")

    bucket.upload_bytes(json_bytes, b2_path)
    print(f"Backup uploaded: {b2_path} ({len(json_bytes)} bytes)")
    return {"ok": True, "path": b2_path, "bytes": len(json_bytes)}

if __name__ == "__main__":
    result = backup_to_b2()
    if not result.get("ok"):
        sys.exit(1)
