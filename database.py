from db import _DB, DRIVER
from auth import hash_password

PK = "INTEGER PRIMARY KEY AUTOINCREMENT" if DRIVER == "sqlite" else "SERIAL PRIMARY KEY"

async def init_db():
    print(f"[DB] Initializing database with driver: {DRIVER}")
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
            CREATE TABLE IF NOT EXISTS monitors (
                id {PK},
                user_id INTEGER NOT NULL,
                name TEXT DEFAULT '',
                url TEXT NOT NULL,
                type TEXT DEFAULT 'http',
                keyword TEXT DEFAULT '',
                port INTEGER DEFAULT 0,
                interval INTEGER DEFAULT 30,
                status TEXT DEFAULT 'pending',
                last_check TIMESTAMP,
                response_time REAL,
                down_since TIMESTAMP,
                ssl_expiry TEXT DEFAULT '',
                domain_expiry TEXT DEFAULT '',
                uptime_count INTEGER DEFAULT 0,
                down_count INTEGER DEFAULT 0,
                notified INTEGER DEFAULT 0,
                is_public INTEGER DEFAULT 0,
                custom_headers TEXT DEFAULT '{{}}',
                method TEXT DEFAULT 'GET',
                expected_status INTEGER DEFAULT 0,
                maintenance_from TEXT DEFAULT '',
                maintenance_to TEXT DEFAULT '',
                response_history TEXT DEFAULT '[]',
                tags TEXT DEFAULT '',
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute(f"""
            CREATE TABLE IF NOT EXISTS incidents (
                id {PK},
                monitor_id INTEGER,
                started_at TIMESTAMP,
                ended_at TIMESTAMP,
                duration INTEGER,
                root_cause TEXT DEFAULT '',
                FOREIGN KEY(monitor_id) REFERENCES monitors(id)
            )
        """)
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
            CREATE TABLE IF NOT EXISTS servers (
                id {PK},
                user_id INTEGER NOT NULL,
                hostname TEXT DEFAULT '',
                token TEXT UNIQUE NOT NULL,
                cpu REAL DEFAULT 0,
                ram REAL DEFAULT 0,
                disk REAL DEFAULT 0,
                last_heartbeat TIMESTAMP,
                ip TEXT DEFAULT '',
                uptime TEXT DEFAULT '',
                load_avg TEXT DEFAULT '',
                os_info TEXT DEFAULT '',
                docker_count INTEGER DEFAULT 0,
                nginx_status TEXT DEFAULT '',
                db_mysql TEXT DEFAULT '',
                db_postgres TEXT DEFAULT '',
                db_redis TEXT DEFAULT '',
                bw_rx REAL DEFAULT 0,
                bw_tx REAL DEFAULT 0,
                latency REAL DEFAULT 0,
                disk_growth REAL DEFAULT 0,
                svc_count INTEGER DEFAULT 0,
                proj_count INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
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
        # Migrate servers table for new metric columns
        _server_new_cols = [
            ("ip", "TEXT DEFAULT ''"),
            ("uptime", "TEXT DEFAULT ''"),
            ("load_avg", "TEXT DEFAULT ''"),
            ("os_info", "TEXT DEFAULT ''"),
            ("docker_count", "INTEGER DEFAULT 0"),
            ("nginx_status", "TEXT DEFAULT ''"),
            ("db_mysql", "TEXT DEFAULT ''"),
            ("db_postgres", "TEXT DEFAULT ''"),
            ("db_redis", "TEXT DEFAULT ''"),
            ("bw_rx", "REAL DEFAULT 0"),
            ("bw_tx", "REAL DEFAULT 0"),
            ("latency", "REAL DEFAULT 0"),
            ("disk_growth", "REAL DEFAULT 0"),
            ("svc_count", "INTEGER DEFAULT 0"),
            ("proj_count", "INTEGER DEFAULT 0"),
            ("projects", "TEXT DEFAULT '[]'"),
            ("ram_alerted", "INTEGER DEFAULT 0"),
            ("cpu_alerted", "INTEGER DEFAULT 0"),
            ("disk_alerted", "INTEGER DEFAULT 0"),
            ("offline_alerted", "INTEGER DEFAULT 0"),
        ]
        if DRIVER == "postgres":
            for col, typ in _server_new_cols:
                try:
                    await db.execute(f"ALTER TABLE servers ADD COLUMN IF NOT EXISTS {col} {typ}")
                except:
                    pass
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
            except:
                pass
            try:
                await db.execute(
                    "ALTER TABLE vault ALTER COLUMN password_changed_at"
                    " TYPE TIMESTAMP USING NULLIF(password_changed_at, '')::TIMESTAMP"
                )
            except:
                pass
        elif DRIVER == "sqlite":
            for col, typ in _server_new_cols:
                try:
                    await db.execute(f"ALTER TABLE servers ADD COLUMN {col} {typ}")
                except:
                    pass

        # Migrate notes: done / done_at
        for col, typ in [("done", "INTEGER DEFAULT 0"), ("done_at", "TIMESTAMP")]:
            try:
                if DRIVER == "postgres":
                    await db.execute(f"ALTER TABLE notes ADD COLUMN IF NOT EXISTS {col} {typ}")
                else:
                    await db.execute(f"ALTER TABLE notes ADD COLUMN {col} {typ}")
            except Exception as e:
                print(f"Migration warning: Could not add column {col} to notes table: {e}")

        # Daily follow-up tables are created above; add missing columns if older installs need them.
        for table, cols in [
            ("daily_questions", [("active", "INTEGER DEFAULT 1"), ("start_date", "TEXT DEFAULT ''"), ("updated_at", "TIMESTAMP"), ("schedule_type", "TEXT DEFAULT 'daily'"), ("weekday", "INTEGER DEFAULT 0")]),
            ("daily_checkins", [("answer", "TEXT DEFAULT 'yes'"), ("restricted", "INTEGER DEFAULT 0"), ("updated_at", "TIMESTAMP")]),
        ]:
            for col, typ in cols:
                try:
                    if DRIVER == "postgres":
                        await db.execute(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {col} {typ}")
                    else:
                        await db.execute(f"ALTER TABLE {table} ADD COLUMN {col} {typ}")
                except Exception as e:
                    print(f"Migration warning: Could not add column {col} to {table} table: {e}")

        # Migrate vault: TOTP fields and authenticator: vault_id
        vault_new_cols = [
            ("totp_secret", "TEXT DEFAULT ''"),
            ("totp_issuer", "TEXT DEFAULT ''"),
        ]
        for col, typ in vault_new_cols:
            try:
                if DRIVER == "postgres":
                    await db.execute(f"ALTER TABLE vault ADD COLUMN IF NOT EXISTS {col} {typ}")
                elif DRIVER == "sqlite":
                    await db.execute(f"ALTER TABLE vault ADD COLUMN {col} {typ}")
            except:
                pass

        try:
            if DRIVER == "postgres":
                await db.execute("ALTER TABLE authenticator ADD COLUMN IF NOT EXISTS vault_id INTEGER DEFAULT 0")
            elif DRIVER == "sqlite":
                await db.execute("ALTER TABLE authenticator ADD COLUMN vault_id INTEGER DEFAULT 0")
        except:
            pass

        # Migrate users: webauthn_challenge for passkey flow
        try:
            if DRIVER == "postgres":
                await db.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS webauthn_challenge TEXT DEFAULT ''")
            elif DRIVER == "sqlite":
                await db.execute("ALTER TABLE users ADD COLUMN webauthn_challenge TEXT DEFAULT ''")
        except:
            pass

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
            try:
                await db.execute("ALTER TABLE users ADD COLUMN avatar TEXT DEFAULT ''")
            except:
                pass

        # SQLite-only: add columns that may be missing from older schemas
        if DRIVER == "sqlite":
            for col, typ in [
                ("vault_key", "TEXT DEFAULT ''"),
                ("master_pin_hash", "TEXT DEFAULT ''"),
                ("master_pin_salt", "TEXT DEFAULT ''"),
                ("pin_enabled", "INTEGER DEFAULT 0"),
                ("pin_timeout_minutes", "INTEGER DEFAULT 5"),
                ("response_history", "TEXT DEFAULT '[]'"),
                ("tags", "TEXT DEFAULT ''"),
                ("category", "TEXT DEFAULT ''"),
                ("password_changed_at", "TEXT DEFAULT ''"),
                ("favorite", "INTEGER DEFAULT 0"),
                ("api_token", "TEXT DEFAULT ''"),
                ("secret_key", "TEXT DEFAULT ''"),
                ("folder", "TEXT DEFAULT ''"),
            ]:
                tbl = "vault" if col in ("category", "password_changed_at", "favorite", "api_token", "secret_key", "folder") else \
                       "monitors" if col in ("response_history", "tags") else "users"
                try:
                    await db.execute(f"ALTER TABLE {tbl} ADD COLUMN {col} {typ}")
                except:
                    pass

        # ── Feature: Auto-lock timeout ──
        for col, typ in [("auto_lock_mobile", "INTEGER DEFAULT 60"), ("auto_lock_desktop", "INTEGER DEFAULT 300")]:
            try:
                await db.execute(f"ALTER TABLE users ADD COLUMN {col} {typ}")
            except:
                pass

        # ── Feature: Clipboard auto-clear ──
        for col, typ in [("clipboard_clear_secs", "INTEGER DEFAULT 30")]:
            try:
                await db.execute(f"ALTER TABLE users ADD COLUMN {col} {typ}")
            except:
                pass

        # ── Feature: Travel mode ──
        for col, typ in [("travel_mode", "INTEGER DEFAULT 0"), ("travel_mode_pin", "TEXT DEFAULT ''"), ("travel_mode_expiry", "TIMESTAMP"), ("hidden_vault_ids", "TEXT DEFAULT ''")]:
            try:
                await db.execute(f"ALTER TABLE users ADD COLUMN {col} {typ}")
            except:
                pass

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
            try:
                await db.execute(f"ALTER TABLE users ADD COLUMN {col} {typ}")
            except:
                pass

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
            try:
                await db.execute(f"ALTER TABLE users ADD COLUMN {col} {typ}")
            except:
                pass

        # ── Feature: Screenshot prevention ──
        for col, typ in [("screenshot_prevent", "INTEGER DEFAULT 0"), ("blur_on_focus_loss", "INTEGER DEFAULT 0")]:
            try:
                await db.execute(f"ALTER TABLE users ADD COLUMN {col} {typ}")
            except:
                pass

        # ── Biometric enforcement ──
        for col, typ in [("biometric_required", "INTEGER DEFAULT 0"), ("biometric_for_copy", "INTEGER DEFAULT 0"), ("biometric_for_notes", "INTEGER DEFAULT 0"), ("biometric_available", "INTEGER DEFAULT 0"), ("fallback_pin", "TEXT DEFAULT ''")]:
            try:
                await db.execute(f"ALTER TABLE users ADD COLUMN {col} {typ}")
            except:
                pass

        # ── SMS 2FA tracking ──
        for col, typ in [("phone", "TEXT DEFAULT ''"), ("sms_2fa_accounts", "TEXT DEFAULT '[]'")]:
            try:
                await db.execute(f"ALTER TABLE users ADD COLUMN {col} {typ}")
            except:
                pass

        # ── Share links max views ──
        for col, typ in [("max_views", "INTEGER DEFAULT 1"), ("view_count", "INTEGER DEFAULT 0")]:
            try:
                await db.execute(f"ALTER TABLE share_links ADD COLUMN {col} {typ}")
            except:
                pass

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

        # ── Add disabled column for existing databases ──
        try:
            await db.execute("ALTER TABLE users ADD COLUMN disabled INTEGER DEFAULT 0")
        except:
            pass

        await db.commit()
