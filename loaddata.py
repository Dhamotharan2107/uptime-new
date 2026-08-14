import json, os, sys, sqlite3
from datetime import datetime
from pathlib import Path

from b2sdk.v2 import InMemoryAccountInfo, B2Api

BUCKET_FILE = Path(__file__).resolve().parent / "bucket.txt"
LOCAL_JSON = Path(__file__).resolve().parent / "dbjson" / "opentrack" / "august" / "07-08-2026" / "db.json"

# Target backup. Default to the exact date requested. Override with B2_PATH env var
# or a CLI positional/--b= argument, e.g.:
#   python loaddata.py --b=opentrack/august/07-08-2026/db.json
B2_PATH = os.getenv(
    "B2_PATH",
    "opentrack/august/07-08-2026/db.json",
)
TMP_JSON = os.getenv("LOAD_TMP", str(Path(__file__).resolve().parent / "_load_tmp.json"))

# Keep the restore target aligned with the application's database adapter.
# db.py intentionally uses local SQLite in the deployed Space, even when stale
# PostgreSQL environment variables are present.
from db import DRIVER, DATABASE_URL, SQLITE_PATH

DB_PATH = SQLITE_PATH


def read_bucket_config(path):
    config = {}
    lines = [l.strip() for l in Path(path).read_text(encoding="utf-8").splitlines()]
    i = 0
    while i < len(lines):
        if ":" in lines[i]:
            parts = lines[i].split(":", 1)
            key = parts[0].strip()
            after = parts[1].strip()
            if after:
                config[key] = after
            elif i + 1 < len(lines) and ":" not in lines[i + 1]:
                config[key] = lines[i + 1]
                i += 1
        i += 1
    return config


def get_bucket():
    # HF Spaces normally provides these as environment variables; bucket.txt
    # is optional and is not present in the container image.
    cfg = read_bucket_config(BUCKET_FILE) if BUCKET_FILE.is_file() else {}
    key_id = os.getenv("B2_KEY_ID") or cfg.get("keyID", "")
    app_key = os.getenv("B2_APP_KEY") or cfg.get("applicationKey", "")
    if not key_id or not app_key:
        raise RuntimeError("Missing B2 credentials (set env or bucket.txt)")
    info = InMemoryAccountInfo()
    api = B2Api(info)
    api.authorize_account("production", key_id, app_key)
    buckets = list(api.list_buckets())
    desired = os.getenv("B2_BUCKET") or cfg.get("bucket_is", "")
    for b in buckets:
        if b.name == desired:
            return b
    return buckets[0] if buckets else None


def download_json():
    # The deployed Space carries the approved restore snapshot in the repo.
    # Restore locally so startup does not depend on B2 availability or config.
    if not LOCAL_JSON.is_file():
        raise FileNotFoundError(f"Local restore snapshot missing: {LOCAL_JSON}")
    print(f"[loaddata] Loading local snapshot {LOCAL_JSON}")
    return str(LOCAL_JSON)


# ---------------------------------------------------------------------------
# SQLite target
# ---------------------------------------------------------------------------

def _load_sqlite(data):
    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA foreign_keys=OFF")
    total, skipped = 0, 0
    for table, rows in data.items():
        if not isinstance(rows, list) or not rows:
            print(f"[loaddata] {table}: empty, skipped")
            continue
        try:
            existing = [r[1] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()]
        except Exception as e:
            print(f"[loaddata] {table}: table missing -> {e}")
            skipped += 1
            continue
        n = 0
        for row in rows:
            if not isinstance(row, dict):
                continue
            keys = [k for k in row.keys() if k in existing]
            if not keys:
                # No matching columns (e.g. table doesn't exist in this schema);
                # skip instead of generating invalid SQL like `INSERT () VALUES ()`.
                print(f"[loaddata] {table} row id={row.get('id')}: skipped (no matching columns)")
                continue
            vals = [row[k] for k in keys]
            ph = ",".join(["?"] * len(keys))
            colsql = ",".join(keys)
            try:
                conn.execute(f"INSERT OR REPLACE INTO {table} ({colsql}) VALUES ({ph})", vals)
                n += 1
            except Exception as e:
                print(f"[loaddata] {table} row id={row.get('id')}: {e}")
        total += n
        print(f"[loaddata] {table}: inserted {n}")
    conn.commit()
    conn.close()
    print(f"[loaddata] Done. Loaded {total} rows, skipped {skipped} tables.")


# ---------------------------------------------------------------------------
# PostgreSQL target
# ---------------------------------------------------------------------------

def _pg_cast(v):
    return v


async def _load_postgres(data):
    import asyncpg
    import ssl as _ssl

    ssl_ctx = _ssl.create_default_context()
    ssl_ctx.check_hostname = False
    ssl_ctx.verify_mode = _ssl.CERT_NONE
    url = DATABASE_URL.split("?")[0]
    conn = await asyncpg.connect(url, ssl=ssl_ctx)

    total, skipped = 0, 0
    try:
        for table, rows in data.items():
            if not isinstance(rows, list) or not rows:
                print(f"[loaddata] {table}: empty, skipped")
                continue
            try:
                existing = [
                    r["column_name"]
                    for r in await conn.fetch(
                        "SELECT column_name FROM information_schema.columns "
                        "WHERE table_schema='public' AND table_name=$1",
                        table,
                    )
                ]
            except Exception as e:
                print(f"[loaddata] {table}: could not inspect schema -> {e}")
                skipped += 1
                continue
            if not existing:
                print(f"[loaddata] {table}: table missing -> skipped")
                skipped += 1
                continue
            n = 0
            for row in rows:
                if not isinstance(row, dict):
                    continue
                keys = [k for k in row.keys() if k in existing]
                if not keys:
                    continue
                vals = [_convert_pg_import(row[k]) for k in keys]
                ph = ",".join(f"${i+1}" for i in range(len(keys)))
                colsql = ",".join(f'"{k}"' for k in keys)
                try:
                    await conn.execute(
                        f'INSERT INTO "{table}" ({colsql}) VALUES ({ph}) '
                        f'ON CONFLICT ("id") DO UPDATE SET '
                        + ",".join(f'"{k}"=EXCLUDED."{k}"' for k in keys if k != "id"),
                        *vals,
                    )
                    n += 1
                except Exception as e:
                    print(f"[loaddata] {table} row id={row.get('id')}: {e}")
            total += n
            print(f"[loaddata] {table}: inserted {n}")
    finally:
        await conn.close()
    print(f"[loaddata] Done. Loaded {total} rows, skipped {skipped} tables.")


def _convert_pg_import(v):
    if isinstance(v, dict):
        return json.dumps(v)
    if isinstance(v, list):
        return json.dumps(v)
    return v


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def run_loaddata(b2_path=None):
    """Download a backup from B2 and load it into the configured DB.

    Infers the target from the app config: PostgreSQL when DB_DRIVER is postgres
    and DATABASE_URL is set, otherwise the SQLite file DB_PATH. Returns a dict.
    """
    global B2_PATH
    if b2_path:
        B2_PATH = b2_path
    try:
        path = download_json()
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        if DRIVER == "postgres" and DATABASE_URL:
            import asyncio
            asyncio.run(_load_postgres(data))
        else:
            sqlite_path = DB_PATH
            if not os.path.isfile(sqlite_path):
                print(f"[loaddata] DB_PATH {sqlite_path} does not exist; creating empty file")
                sqlite3.connect(sqlite_path).close()
            _load_sqlite(data)
        try:
            os.remove(TMP_JSON)
        except Exception:
            pass
        return {"ok": True, "b2_path": B2_PATH, "driver": DRIVER}
    except Exception as e:
        print(f"[loaddata] FAILED: {e}")
        return {"ok": False, "error": str(e)}


def main():
    argv = [a for a in sys.argv[1:]]
    global B2_PATH
    if argv:
        for a in argv:
            if a.startswith("--b2="):
                B2_PATH = a[5:]
            elif a.startswith("--b="):
                B2_PATH = a[4:]
            elif not a.startswith("-"):
                B2_PATH = a
    result = run_loaddata()
    if not result.get("ok"):
        sys.exit(1)


if __name__ == "__main__":
    main()
