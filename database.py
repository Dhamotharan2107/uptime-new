from db import _DB, DRIVER, DBUnavailable
from auth import hash_password

PK = "INTEGER PRIMARY KEY AUTOINCREMENT" if DRIVER == "sqlite" else "SERIAL PRIMARY KEY"

async def _has_column(db, table, col):
    try:
        if DRIVER == "sqlite":
            rows = await db.fetchall(f"PRAGMA table_info({table})")
            return any(r.get("name") == col for r in rows)
        elif DRIVER == "postgres":
            row = await db.fetchone(
                "SELECT 1 FROM information_schema.columns "
                "WHERE table_schema='public' AND table_name=? AND column_name=?",
                [table, col],
            )
            return row is not None
        elif DRIVER == "mysql":
            rows = await db.fetchall(f"SHOW COLUMNS FROM {table}")
            return any(r.get("Field") == col for r in rows)
    except Exception:
        return False
    return False

async def _ensure_column(db, table, col, typ):
    if await _has_column(db, table, col):
        return
    try:
        await db.execute(f"ALTER TABLE {table} ADD COLUMN {col} {typ}")
    except Exception as e:
        print(f"Migration warning: Could not add column {col} to {table} table: {e}")

async def schema_ready():
    """Cheap probe used on serverless cold starts.

    Returns True when the core tables already exist, so the full init/migration
    DDL can be skipped. On Vercel every new instance runs startup concurrently,
    and replaying dozens of DDL statements there wastes connections and time.
    """
    try:
        async with _DB() as db:
            for table in ("users", "vault", "authenticator", "audit_log", "share_links", "portfolio_visits", "vault_history"):
                await db.fetchone(f"SELECT 1 FROM {table} LIMIT 1")
            # Also probe columns added by later migrations. If any are missing
            # the full init_db() migration must run; otherwise v3 deployments
            # stay stuck on an old schema because all core tables exist.
            await db.fetchone(
                "SELECT totp_secret, totp_issuer, folder, api_token, secret_key, category, favorite FROM vault LIMIT 1"
            )
            await db.fetchone("SELECT vault_id FROM authenticator LIMIT 1")
            await db.fetchone("SELECT vault_key, master_pin_hash, master_pin_salt, pin_enabled, disabled FROM users LIMIT 1")
            if DRIVER == "postgres":
                # Older deployments created password_changed_at as TEXT with a
                # DEFAULT ''. Writes pass a datetime for this column, so the
                # migration must run or every vault save/update returns 500.
                row = await db.fetchone(
                    "SELECT data_type FROM information_schema.columns "
                    "WHERE table_schema='public' AND table_name='vault' AND column_name='password_changed_at'"
                )
                if row and (row.get("data_type") or "").lower() not in (
                    "timestamp without time zone",
                    "timestamp with time zone",
                ):
                    return False
        return True
    except DBUnavailable:
        # Database is busy/unreachable: not a missing-schema signal. Let the
        # caller skip DDL instead of piling more connection attempts on top.
        raise
    except Exception:
        return False


async def init_db():
    print(f"[DB] Initializing database with driver: {DRIVER}")
    # MCP / OAuth / workspace-task tables (also lazily ensured at runtime).
    try:
        import openhtml_mcp as _mcp

        await _mcp.ensure_tables()
    except Exception as e:
        print(f"[DB] MCP table init warning: {e}")
    async with _DB() as db:
        if DRIVER == "mysql":
            try:
                await db.execute("SET SESSION sql_mode = ''")
            except Exception as e:
                print(f"[DB] Warning: Could not set sql_mode: {e}")
        try:
            await db.execute(f"""
                CREATE TABLE IF NOT EXISTS users (
                    id {PK},
                    username TEXT UNIQUE NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    password TEXT NOT NULL,
                    telegram_chat_id TEXT DEFAULT '',
                    vault_key TEXT DEFAULT '',
                    master_pin_hash TEXT DEFAULT '',
                    master_pin_salt TEXT DEFAULT '',
                    pin_enabled INTEGER DEFAULT 0,
                    pin_timeout_minutes INTEGER DEFAULT 5,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    disabled INTEGER DEFAULT 0
                )
            """)
            print("[DB] Users table created or already exists")
        except Exception as e:
            print(f"[DB] Error creating users table: {e}")
            raise
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS vault (
                id {PK},
                user_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                url TEXT DEFAULT '',
                username TEXT DEFAULT '',
                password TEXT DEFAULT '',
                api_key TEXT DEFAULT '',
                api_token TEXT DEFAULT '',
                secret_key TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                category TEXT DEFAULT '',
                folder TEXT DEFAULT '',
                password_changed_at TIMESTAMP,
                favorite INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS authenticator (
                id {PK},
                user_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                issuer TEXT DEFAULT '',
                secret TEXT NOT NULL,
                algorithm TEXT DEFAULT 'SHA1',
                digits INTEGER DEFAULT 6,
                period INTEGER DEFAULT 30,
                category TEXT DEFAULT '',
                favorite INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS audit_log (
                id {PK},
                user_id INTEGER NOT NULL,
                action TEXT NOT NULL,
                detail TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS backup_codes (
                id {PK},
                user_id INTEGER NOT NULL,
                code_hash TEXT NOT NULL,
                used_at TIMESTAMP,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS share_links (
                id {PK},
                user_id INTEGER NOT NULL,
                vault_id INTEGER NOT NULL,
                token TEXT UNIQUE NOT NULL,
                expires_at TIMESTAMP NOT NULL,
                used_at TIMESTAMP,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id),
                FOREIGN KEY(vault_id) REFERENCES vault(id)
            )
        """)
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS emergency_requests (
                id {PK},
                user_id INTEGER NOT NULL,
                trusted_contact TEXT DEFAULT '',
                note TEXT DEFAULT '',
                status TEXT DEFAULT 'requested',
                requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                approved_at TIMESTAMP,
                available_at TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS notes (
                id {PK},
                user_id INTEGER NOT NULL,
                title TEXT DEFAULT '',
                content TEXT DEFAULT '',
                reminder_at TIMESTAMP,
                reminder_sent INTEGER DEFAULT 0,
                done INTEGER DEFAULT 0,
                done_at TIMESTAMP,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS daily_questions (
                id {PK},
                user_id INTEGER NOT NULL,
                question TEXT NOT NULL,
                active INTEGER DEFAULT 1,
                start_date TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS daily_checkins (
                id {PK},
                user_id INTEGER NOT NULL,
                question_id INTEGER NOT NULL,
                checkin_date TEXT NOT NULL,
                answer TEXT DEFAULT 'yes',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(user_id, question_id, checkin_date),
                FOREIGN KEY(user_id) REFERENCES users(id),
                FOREIGN KEY(question_id) REFERENCES daily_questions(id)
            )
        """)
        if DRIVER != "sqlite":
            await db.execute(f"""
                CREATE TABLE IF NOT EXISTS vault_history (
                    id {PK},
                    user_id INTEGER NOT NULL,
                    vault_id INTEGER NOT NULL,
                    field TEXT NOT NULL,
                    old_value TEXT DEFAULT '',
                    new_value TEXT DEFAULT '',
                    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY(user_id) REFERENCES users(id),
                    FOREIGN KEY(vault_id) REFERENCES vault(id)
                )
            """)
            await db.execute(f"""
                CREATE TABLE IF NOT EXISTS webauthn_credentials (
                    id {PK},
                    user_id INTEGER NOT NULL,
                    credential_id TEXT UNIQUE NOT NULL,
                    public_key TEXT NOT NULL,
                    sign_count INTEGER DEFAULT 0,
                    name TEXT DEFAULT '',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY(user_id) REFERENCES users(id)
                )
""")
        if DRIVER == "postgres":
            for col, typ in [
                ("api_token", "TEXT DEFAULT ''"),
                ("secret_key", "TEXT DEFAULT ''"),
                ("folder", "TEXT DEFAULT ''"),
            ]:
                try:
                    await db.execute(f"ALTER TABLE vault ADD COLUMN IF NOT EXISTS {col} {typ}")
                except:
                    pass
            # Migrate password_changed_at from TEXT to TIMESTAMP (two steps: drop default, then retype)
            try:
                await db.execute(
                    "ALTER TABLE vault ALTER COLUMN password_changed_at DROP DEFAULT"
                )
            except Exception as e:
                print(f"[DB] password_changed_at drop default skipped: {e}")
            try:
                await db.execute(
                    "ALTER TABLE vault ALTER COLUMN password_changed_at"
                    " TYPE TIMESTAMP USING NULLIF(password_changed_at, '')::TIMESTAMP"
                )
            except Exception as e:
                print(f"[DB] password_changed_at retype skipped: {e}")
        elif DRIVER == "sqlite":
            pass

        # Migrate notes: done / done_at
        for col, typ in [("done", "INTEGER DEFAULT 0"), ("done_at", "TIMESTAMP")]:
            if DRIVER == "postgres":
                await _ensure_column(db, "notes", col, typ)
            else:
                await _ensure_column(db, "notes", col, typ)

        # Daily follow-up tables are created above; add missing columns if older installs need them.
        for table, cols in [
            ("daily_questions", [("active", "INTEGER DEFAULT 1"), ("start_date", "TEXT DEFAULT ''"), ("updated_at", "TIMESTAMP"), ("schedule_type", "TEXT DEFAULT 'daily'"), ("weekday", "INTEGER DEFAULT 0")]),
            ("daily_checkins", [("answer", "TEXT DEFAULT 'yes'"), ("restricted", "INTEGER DEFAULT 0"), ("updated_at", "TIMESTAMP")]),
        ]:
            for col, typ in cols:
                await _ensure_column(db, table, col, typ)

        # Migrate vault: TOTP fields and authenticator: vault_id
        vault_new_cols = [
            ("totp_secret", "TEXT DEFAULT ''"),
            ("totp_issuer", "TEXT DEFAULT ''"),
        ]
        for col, typ in vault_new_cols:
            await _ensure_column(db, "vault", col, typ)

        await _ensure_column(db, "authenticator", "vault_id", "INTEGER DEFAULT 0")

        # Migrate users: webauthn_challenge for passkey flow
        await _ensure_column(db, "users", "webauthn_challenge", "TEXT DEFAULT ''")

        # Create vault_history table for SQLite
        if DRIVER == "sqlite":
            await db.execute("""
                CREATE TABLE IF NOT EXISTS vault_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    vault_id INTEGER NOT NULL,
                    field TEXT NOT NULL,
                    old_value TEXT DEFAULT '',
                    new_value TEXT DEFAULT '',
                    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY(user_id) REFERENCES users(id),
                    FOREIGN KEY(vault_id) REFERENCES vault(id)
                )
            """)
            await db.execute("""
                CREATE TABLE IF NOT EXISTS webauthn_credentials (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    credential_id TEXT UNIQUE NOT NULL,
                    public_key TEXT NOT NULL,
                    sign_count INTEGER DEFAULT 0,
                    name TEXT DEFAULT '',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY(user_id) REFERENCES users(id)
                )
            """)

        # Migrate users: avatar
        if DRIVER == "sqlite":
            await _ensure_column(db, "users", "avatar", "TEXT DEFAULT ''")

        # SQLite-only: add columns that may be missing from older schemas
        if DRIVER == "sqlite":
            for col, typ in [
                ("vault_key", "TEXT DEFAULT ''"),
                ("master_pin_hash", "TEXT DEFAULT ''"),
                ("master_pin_salt", "TEXT DEFAULT ''"),
                ("pin_enabled", "INTEGER DEFAULT 0"),
                ("pin_timeout_minutes", "INTEGER DEFAULT 5"),
                ("category", "TEXT DEFAULT ''"),
                ("password_changed_at", "TEXT DEFAULT ''"),
                ("favorite", "INTEGER DEFAULT 0"),
                ("api_token", "TEXT DEFAULT ''"),
                ("secret_key", "TEXT DEFAULT ''"),
                ("folder", "TEXT DEFAULT ''"),
            ]:
                tbl = "vault" if col in ("category", "password_changed_at", "favorite", "api_token", "secret_key", "folder") else "users"
                await _ensure_column(db, tbl, col, typ)

        # ── Feature: Auto-lock timeout ──
        for col, typ in [("auto_lock_mobile", "INTEGER DEFAULT 60"), ("auto_lock_desktop", "INTEGER DEFAULT 300")]:
            await _ensure_column(db, "users", col, typ)

        # ── Feature: Clipboard auto-clear ──
        for col, typ in [("clipboard_clear_secs", "INTEGER DEFAULT 30")]:
            await _ensure_column(db, "users", col, typ)

        # ── Feature: Travel mode ──
        for col, typ in [("travel_mode", "INTEGER DEFAULT 0"), ("travel_mode_pin", "TEXT DEFAULT ''"), ("travel_mode_expiry", "TIMESTAMP"), ("hidden_vault_ids", "TEXT DEFAULT ''")]:
            await _ensure_column(db, "users", col, typ)

        # ── Feature: Session management ──
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS sessions (
                id {PK},
                user_id INTEGER NOT NULL,
                device_name TEXT DEFAULT '',
                os TEXT DEFAULT '',
                browser TEXT DEFAULT '',
                ip TEXT DEFAULT '',
                location TEXT DEFAULT '',
                last_active TIMESTAMP,
                token_hash TEXT DEFAULT '',
                is_current INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS session_actions (
                id {PK},
                session_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                action TEXT NOT NULL,
                detail TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(session_id) REFERENCES sessions(id),
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)

        # ── Feature: Dark web monitor ──
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS hibp_scans (
                id {PK},
                user_id INTEGER NOT NULL,
                email TEXT NOT NULL,
                scan_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                breaches TEXT DEFAULT '[]',
                new_breaches INTEGER DEFAULT 0,
                reviewed INTEGER DEFAULT 0,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        for col, typ in [("hibp_api_key", "TEXT DEFAULT ''"), ("last_hibp_scan", "TIMESTAMP")]:
            await _ensure_column(db, "users", col, typ)

        # ── Feature: Recovery codes vault ──
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS recovery_codes (
                id {PK},
                user_id INTEGER NOT NULL,
                account_name TEXT NOT NULL,
                codes TEXT NOT NULL,
                code_status TEXT DEFAULT 'active',
                date_saved TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                notes TEXT DEFAULT '',
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)

        # ── Feature: Duress / decoy vault ──
        for col, typ in [("duress_password", "TEXT DEFAULT ''"), ("decoy_vault_json", "TEXT DEFAULT '[]'")]:
            await _ensure_column(db, "users", col, typ)

        # ── Feature: Screenshot prevention ──
        for col, typ in [("screenshot_prevent", "INTEGER DEFAULT 0"), ("blur_on_focus_loss", "INTEGER DEFAULT 0")]:
            await _ensure_column(db, "users", col, typ)

        # ── Biometric enforcement ──
        for col, typ in [("biometric_required", "INTEGER DEFAULT 0"), ("biometric_for_copy", "INTEGER DEFAULT 0"), ("biometric_for_notes", "INTEGER DEFAULT 0"), ("biometric_available", "INTEGER DEFAULT 0"), ("fallback_pin", "TEXT DEFAULT ''")]:
            await _ensure_column(db, "users", col, typ)

        # ── SMS 2FA tracking ──
        for col, typ in [("phone", "TEXT DEFAULT ''"), ("sms_2fa_accounts", "TEXT DEFAULT '[]'")]:
            await _ensure_column(db, "users", col, typ)

        # ── Share links max views ──
        for col, typ in [("max_views", "INTEGER DEFAULT 1"), ("view_count", "INTEGER DEFAULT 0")]:
            await _ensure_column(db, "share_links", col, typ)

        # ── Forgot password tokens ──
        if DRIVER == "sqlite":
            await db.execute("""
                CREATE TABLE IF NOT EXISTS forgot_password_tokens (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    token TEXT UNIQUE NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    expires_at TIMESTAMP NOT NULL,
                    used_at TIMESTAMP,
                    FOREIGN KEY(user_id) REFERENCES users(id)
                )
            """)
        else:
            await db.execute("""
                CREATE TABLE IF NOT EXISTS forgot_password_tokens (
                    id BIGSERIAL PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    token TEXT UNIQUE NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    expires_at TIMESTAMP NOT NULL,
                    used_at TIMESTAMP,
                    FOREIGN KEY(user_id) REFERENCES users(id)
                )
            """)

        # ── Admin user initialization ──
        try:
            admin_exists = await db.fetchone("SELECT id FROM users WHERE username='opentrack'")
            if not admin_exists:
                await db.execute(
                    "INSERT INTO users (username, email, password) VALUES (?, ?, ?)",
                    ["opentrack", "admin@uptimewatch.local", hash_password("Opentrack@2107")]
                )
                await db.commit()
        except Exception as e:
            print(f"[init_db] Failed to create admin user: {e}")

        # Add columns only when they are missing.  This avoids emitting a
        # duplicate-column error on every startup for already-migrated DBs.
        await _ensure_column(db, "users", "disabled", "INTEGER DEFAULT 0")

        await db.commit()
