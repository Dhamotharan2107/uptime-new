"""
Manual, one-time restore of an exported authenticator/vault backup into the
local database (SQLite). This is intentionally NOT wired into app startup —
restores only ever run when you invoke this script yourself.

Usage:
    python restore_backup.py                 # uses authenticator-backup-2026-08-14.json
    python restore_backup.py path/to/file.json
    DB_PATH=/path/to/uptime.db python restore_backup.py ...

Safety:
    - Vault rows are only INSERTED when their id is missing (existing encrypted
      values are never overwritten). New vault rows are encrypted with the
      user's stored vault key before being written.
    - Authenticator rows are upserted (INSERT OR REPLACE), so re-running is safe.
"""
import json
import os
import sqlite3
import sys
from pathlib import Path

BACKUP_DEFAULT = Path(__file__).resolve().parent / "authenticator-backup-2026-08-14.json"
DB_PATH = os.getenv("DB_PATH", str(Path(__file__).resolve().parent / "uptime.db"))


def encrypt_val(key_str, val):
    if not val:
        return ""
    try:
        from cryptography.fernet import Fernet
        return Fernet(key_str.encode()).encrypt(val.encode()).decode()
    except Exception:
        return ""


def load_db(data, path):
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row

    def columns(table):
        try:
            return [r["name"] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()]
        except Exception:
            return []

    vault_cols = columns("vault")
    auth_cols = columns("authenticator")

    # Resolve per-user Fernet vault keys
    keys = {}
    for r in conn.execute("SELECT id, vault_key FROM users"):
        keys[r["id"]] = r["vault_key"] or ""

    stats = {"vault_added": 0, "vault_skipped": 0, "authenticator_upserted": 0}

    # ── Vault ─────────────────────────────────────────────────────────────
    existing_vault_ids = {r["id"] for r in conn.execute("SELECT id FROM vault")}
    for row in data.get("vault", []) or []:
        if not isinstance(row, dict):
            continue
        if row.get("id") in existing_vault_ids:
            stats["vault_skipped"] += 1
            continue
        key = keys.get(row.get("user_id", "")) or keys.get(1, "")
        cols = [c for c in vault_cols if c in row]
        vals = []
        for c in cols:
            v = row[c] if c in row else None
            if c in ("password", "api_key", "api_token", "secret_key"):
                v = encrypt_val(key, v)
            vals.append(v)
        if not cols:
            continue
        ph = ",".join(["?"] * len(cols))
        conn.execute(
            f"INSERT OR IGNORE INTO vault ({','.join(cols)}) VALUES ({ph})",
            vals,
        )
        stats["vault_added"] += 1

    # ── Authenticator ─────────────────────────────────────────────────────
    for row in data.get("authenticator", []) or []:
        if not isinstance(row, dict):
            continue
        cols = [c for c in auth_cols if c in row]
        if not cols:
            continue
        vals = [row[c] for c in cols]
        ph = ",".join(["?"] * len(cols))
        update_cols = ",".join(f'"{c}"=excluded."{c}"' for c in cols if c != "id")
        conn.execute(
            f"INSERT INTO authenticator ({','.join(cols)}) VALUES ({ph}) "
            f"ON CONFLICT(id) DO UPDATE SET {update_cols}",
            vals,
        )
        stats["authenticator_upserted"] += 1

    conn.commit()
    conn.close()
    return stats


def main():
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else BACKUP_DEFAULT
    if not target.is_file():
        print(f"Backup file not found: {target}", file=sys.stderr)
        sys.exit(1)
    print(f"[restore] reading {target}")
    data = json.loads(target.read_text(encoding="utf-8"))
    print(f"[restore] DB: {DB_PATH}")
    stats = load_db(data, DB_PATH)
    print(f"[restore] done: {stats}")


if __name__ == "__main__":
    main()