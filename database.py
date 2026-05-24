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
        for col, tbl, typ in [
            ("email_smtp_host", "users", "TEXT DEFAULT ''"),
            ("email_smtp_port", "users", "INTEGER DEFAULT 587"),
            ("email_smtp_user", "users", "TEXT DEFAULT ''"),
            ("email_smtp_pass", "users", "TEXT DEFAULT ''"),
            ("email_from", "users", "TEXT DEFAULT ''"),
            ("slack_webhook", "users", "TEXT DEFAULT ''"),
            ("discord_webhook", "users", "TEXT DEFAULT ''"),
            ("webhook_url", "users", "TEXT DEFAULT ''"),
            ("vault_key", "users", "TEXT DEFAULT ''"),
            ("custom_headers", "monitors", "TEXT DEFAULT '{}'"),
            ("method", "monitors", "TEXT DEFAULT 'GET'"),
            ("expected_status", "monitors", "INTEGER DEFAULT 0"),
            ("maintenance_from", "monitors", "TEXT DEFAULT ''"),
            ("maintenance_to", "monitors", "TEXT DEFAULT ''"),
            ("root_cause", "incidents", "TEXT DEFAULT ''"),
            ("response_history", "monitors", "TEXT DEFAULT '[]'"),
            ("tags", "monitors", "TEXT DEFAULT ''"),
        ]:
            try:
                await db.execute(f"ALTER TABLE {tbl} ADD COLUMN {col} {typ}")
            except:
                pass
        await db.commit()
