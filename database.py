import aiosqlite, asyncio

DB = "uptime.db"

async def init_db():
    async with aiosqlite.connect(DB) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                telegram_token TEXT DEFAULT '',
                telegram_chat_id TEXT DEFAULT '',
                email_smtp_host TEXT DEFAULT '',
                email_smtp_port INTEGER DEFAULT 587,
                email_smtp_user TEXT DEFAULT '',
                email_smtp_pass TEXT DEFAULT '',
                email_from TEXT DEFAULT '',
                slack_webhook TEXT DEFAULT '',
                discord_webhook TEXT DEFAULT '',
                webhook_url TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS monitors (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
                custom_headers TEXT DEFAULT '{}',
                method TEXT DEFAULT 'GET',
                expected_status INTEGER DEFAULT 0,
                maintenance_from TEXT DEFAULT '',
                maintenance_to TEXT DEFAULT '',
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS incidents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                monitor_id INTEGER,
                started_at TIMESTAMP,
                ended_at TIMESTAMP,
                duration INTEGER,
                root_cause TEXT DEFAULT '',
                FOREIGN KEY(monitor_id) REFERENCES monitors(id)
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS vault (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                url TEXT DEFAULT '',
                username TEXT DEFAULT '',
                password TEXT DEFAULT '',
                api_key TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS authenticator (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
        await db.execute("""
            CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                action TEXT NOT NULL,
                detail TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS backup_codes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                code_hash TEXT NOT NULL,
                used_at TIMESTAMP,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS share_links (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
        await db.execute("""
            CREATE TABLE IF NOT EXISTS emergency_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
        await db.execute("""
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                title TEXT DEFAULT '',
                content TEXT DEFAULT '',
                reminder_at TIMESTAMP,
                reminder_sent INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        for col, tbl, typ in [
            ("vault_key", "users", "TEXT DEFAULT ''"),
            ("custom_headers", "monitors", "TEXT DEFAULT '{}'"),
            ("method", "monitors", "TEXT DEFAULT 'GET'"),
            ("expected_status", "monitors", "INTEGER DEFAULT 0"),
            ("maintenance_from", "monitors", "TEXT DEFAULT ''"),
            ("maintenance_to", "monitors", "TEXT DEFAULT ''"),
            ("root_cause", "incidents", "TEXT DEFAULT ''"),
            ("response_history", "monitors", "TEXT DEFAULT '[]'"),
            ("tags", "monitors", "TEXT DEFAULT ''"),
            ("category", "vault", "TEXT DEFAULT ''"),
            ("password_changed_at", "vault", "TEXT DEFAULT ''"),
            ("favorite", "vault", "INTEGER DEFAULT 0"),
            ("master_pin_hash", "users", "TEXT DEFAULT ''"),
            ("master_pin_salt", "users", "TEXT DEFAULT ''"),
            ("pin_enabled", "users", "INTEGER DEFAULT 0"),
            ("pin_timeout_minutes", "users", "INTEGER DEFAULT 5"),
        ]:
            try:
                await db.execute(f"ALTER TABLE {tbl} ADD COLUMN {col} {typ}")
            except:
                pass
        await db.commit()
