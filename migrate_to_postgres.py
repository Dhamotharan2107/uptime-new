"""Copy a local SQLite database into the Postgres instance in DATABASE_URL.

Usage (Windows PowerShell):

    $env:DATABASE_URL="postgres://avnadmin:PASSWORD@host:15208/defaultdb?sslmode=require"
    .\\.venv\\Scripts\\python.exe migrate_to_postgres.py

    # other source file / wipe the target first
    .\\.venv\\Scripts\\python.exe migrate_to_postgres.py --from uptime-before-restore.db --truncate

    # connection test only
    .\\.venv\\Scripts\\python.exe migrate_to_postgres.py --check

What it does:
  1. connects to Postgres and runs init_db() so the schema exists,
  2. reads every table from the SQLite file,
  3. inserts the rows (upsert on id), casting empty strings to NULL for
     timestamp/number columns,
  4. resets every SERIAL sequence so new inserts do not collide,
  5. prints a per-table row count comparison.
"""

import argparse
import asyncio
import os
import sqlite3
import sys
from datetime import datetime

os.environ.setdefault("DB_DRIVER", "postgres")

from db import _DB, DRIVER, DATABASE_URL, SQLITE_PATH, close_pool, _pg_params  # noqa: E402

TS_TYPES = {
    "timestamp without time zone",
    "timestamp with time zone",
    "date",
    "time without time zone",
    "integer",
    "bigint",
    "smallint",
    "numeric",
    "real",
    "double precision",
    "boolean",
}
SKIP_TABLES = {"sqlite_sequence", "sqlite_stat1", "alembic_version"}


def sqlite_tables(path: str):
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    names = [r["name"] for r in conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    ).fetchall()]
    data = {}
    for name in names:
        rows = [dict(r) for r in conn.execute(f'SELECT * FROM "{name}"').fetchall()]
        data[name] = rows
    conn.close()
    return data


async def pg_columns(db, table: str):
    rows = await db.fetchall(
        "SELECT column_name, data_type FROM information_schema.columns "
        "WHERE table_schema='public' AND table_name=?",
        [table],
    )
    return {r["column_name"]: r["data_type"] for r in rows}


def coerce(value, pg_type):
    if isinstance(value, (bytes, bytearray, memoryview)):
        return bytes(value)
    if value == "" and pg_type in TS_TYPES:
        return None
    if isinstance(value, str) and pg_type in ("timestamp without time zone", "date"):
        for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d"):
            try:
                return datetime.strptime(value, fmt)
            except ValueError:
                continue
        return None
    return value


async def reset_sequences(db):
    tables = await db.fetchall(
        "SELECT table_name FROM information_schema.columns "
        "WHERE table_schema='public' AND column_name='id'"
    )
    for row in tables:
        table = row["table_name"]
        try:
            await db.execute(
                "SELECT setval(pg_get_serial_sequence(?, 'id'), "
                "COALESCE((SELECT MAX(id) FROM \"" + table + "\"), 1), "
                "(SELECT MAX(id) FROM \"" + table + "\") IS NOT NULL)",
                [f"public.{table}"],
            )
        except Exception as e:
            print(f"  ! sequence reset failed for {table}: {e}")


async def check():
    print(f"driver      : {DRIVER}")
    if DRIVER != "postgres" or not DATABASE_URL:
        print("ERROR: set DATABASE_URL to a postgres:// URL (and DB_DRIVER=postgres)")
        return 1
    host = DATABASE_URL.split("@")[-1].split("?")[0]
    print(f"target      : {host}")
    async with _DB() as db:
        ver = await db.fetchone("SELECT version() AS v")
        who = await db.fetchone("SELECT current_database() AS d, current_user AS u")
    print(f"connected   : {who['d']} as {who['u']}")
    print(f"server      : {ver['v'].split(',')[0]}")
    await close_pool()
    return 0


async def migrate(source: str, truncate: bool):
    if DRIVER != "postgres" or not DATABASE_URL:
        print("ERROR: set DATABASE_URL to a postgres:// URL (and DB_DRIVER=postgres)")
        return 1
    if not os.path.isfile(source):
        print(f"ERROR: source database not found: {source}")
        return 1

    print(f"source      : {source}")
    print(f"target      : {DATABASE_URL.split('@')[-1].split('?')[0]}")

    from database import init_db
    await init_db()
    print("schema      : ready")

    data = sqlite_tables(source)
    async with _DB() as db:
        if truncate:
            existing = [r["table_name"] for r in await db.fetchall(
                "SELECT table_name FROM information_schema.tables "
                "WHERE table_schema='public' AND table_type='BASE TABLE'"
            )]
            if existing:
                quoted = ", ".join(f'"{t}"' for t in existing)
                await db.execute(f"TRUNCATE TABLE {quoted} RESTART IDENTITY CASCADE")
                print(f"truncate    : cleared {len(existing)} tables")

        print()
        print(f"{'table':<26}{'sqlite':>8}{'inserted':>10}{'failed':>8}")
        print("-" * 52)
        total, failed = 0, 0
        for table, rows in data.items():
            if table in SKIP_TABLES:
                continue
            cols = await pg_columns(db, table)
            if not cols:
                print(f"{table:<26}{len(rows):>8}{'-':>10}{'-':>8}  (no table in Postgres)")
                continue
            usable = [c for c in rows[0].keys() if c in cols] if rows else []
            if not usable:
                print(f"{table:<26}{len(rows):>8}{'-':>10}{'-':>8}  (no matching columns)")
                continue

            has_id = "id" in usable
            if has_id:
                sql = (
                    f'INSERT INTO "{table}" (' + ",".join(f'"{c}"' for c in usable) + ")"
                    " VALUES (" + ",".join("?" for _ in usable) + ")"
                    ' ON CONFLICT ("id") DO UPDATE SET '
                    + ",".join(f'"{c}"=EXCLUDED."{c}"' for c in usable if c != "id")
                )
            else:
                # Tables without a surrogate id (e.g. app_state) are keyed by
                # their own primary key; plain inserts, duplicates counted.
                sql = (
                    f'INSERT INTO "{table}" (' + ",".join(f'"{c}"' for c in usable) + ")"
                    " VALUES (" + ",".join("?" for _ in usable) + ")"
                )

            ok = 0
            for row in rows:
                params = _pg_params([coerce(row.get(c), cols[c]) for c in usable])
                try:
                    await db.execute(sql, params)
                    ok += 1
                except Exception as e:
                    failed += 1
                    if failed <= 10:
                        print(f"  ! {table} id={row.get('id')}: {e}")
            total += ok
            print(f"{table:<26}{len(rows):>8}{ok:>10}{len(rows) - ok:>8}")

        await reset_sequences(db)
        print()
        print("verification")
        print("-" * 52)
        mismatched = 0
        for table, rows in data.items():
            if table in SKIP_TABLES:
                continue
            cols = await pg_columns(db, table)
            if not cols:
                continue
            got = await db.fetchone(f'SELECT COUNT(*) AS c FROM "{table}"')
            pg_count = got["c"] if got else 0
            flag = "" if pg_count >= len(rows) else "  <-- fewer rows than SQLite"
            if pg_count < len(rows):
                mismatched += 1
            print(f"{table:<26}{len(rows):>8}{pg_count:>10}{flag}")

    await close_pool()
    print()
    print(f"done: {total} rows written, {failed} failed, {mismatched} tables short")
    return 0 if failed == 0 and mismatched == 0 else 2


def main():
    ap = argparse.ArgumentParser(description="Copy SQLite -> Postgres")
    ap.add_argument("--from", dest="source", default=SQLITE_PATH,
                    help="source SQLite file (default: DB_PATH or uptime.db)")
    ap.add_argument("--truncate", action="store_true",
                    help="wipe the target tables before copying")
    ap.add_argument("--check", action="store_true",
                    help="only test the Postgres connection")
    args = ap.parse_args()

    if args.check:
        sys.exit(asyncio.run(check()))
    sys.exit(asyncio.run(migrate(args.source, args.truncate)))


if __name__ == "__main__":
    main()
