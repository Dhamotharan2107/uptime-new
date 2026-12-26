# AGENTS.md - UptimeWatch

## Project Overview

**UptimeWatch** is a self-hosted uptime monitoring and credential vault application with:
- Multiple monitor types (HTTP, SSL, port, DNS, ping, UDP)
- Server monitoring with heartbeat protocol
- Credential vault with encryption
- 2FA authenticator support
- Telegram bot integration for alerts
- Database backups to Backblaze B2
- Optional AI security analysis

**Tech Stack:**
- Backend: FastAPI + asyncio
- Frontend: React + MUI + TailwindCSS (Vite build)
- Database: SQLite/PostgreSQL/MySQL (multi-driver support)
- Browser Extensions: Chrome, Edge, Firefox, Safari
- Deployment: Docker (Hugging Face Spaces)

## Essential Commands

### Development

```bash
# Install Python dependencies
pip install -r requirements.txt

# Install frontend dependencies (in Design System Overview/)
cd "Design System Overview"
pnpm install
cd ..

# Run locally (SQLite)
uvicorn main:app --host 0.0.0.0 --port 7860

# Run with Docker
docker compose up -d
# Then run server inside container
docker exec -it uptimewatch-manager bash -c "uvicorn main:app --host 0.0.0.0 --port 7860"
```

### Building & Deployment

```bash
# Build Docker image with frontend (from project root)
docker build -t uptimewatch-manager .

# Build frontend only (in Design System Overview/)
cd "Design System Overview"
pnpm install
pnpm build
cd ..

# Build browser extensions (from browser-extension/)
node build.js

# Run backup manually
python backup.py
```

### Database

```bash
# SQLite default: uptime.db (auto-created)
# PostgreSQL: docker compose up -d postgres
# MySQL/TiDB: Set DB_DRIVER=mysql in .env
```

## Code Organization

### Core Backend Structure

```
manager/
├── main.py           # FastAPI app, routes, core utilities
├── database.py       # SQLAlchemy-like async ORM with multi-driver support
├── db.py             # Database connection pool, async context manager
├── auth.py           # JWT auth, password hashing, current user dependency
├── monitors.py       # Monitoring logic, check functions, workers
├── bot.py            # Telegram bot polling and message handling
├── captcha.py        # CAPTCHA generation
├── backup.py         # Backblaze B2 backup logic
├── start_server.sh   # Jupyter server entry point (used in Docker)
└── on_startup.sh     # Container startup script (currently empty)
```

### Frontend

```
Design System Overview/
├── package.json      # React + Vite + MUI + Radix UI
└── dist/            # Built assets (created by `pnpm build`)
```

### Browser Extensions

```
browser-extension/
├── build.js         # Extension builder (condenses to single file per browser)
├── chrome/          # Chrome extension
├── edge/            # Microsoft Edge extension
├── firefox/         # Firefox extension
├── safari/          # Safari extension
└── shared/          # Common extension code
```

### Static/Embedded UI

```
static/
├── app.js           # Legacy embedded app
├── ui.css           # Embedded styles
├── login.html       # Login page
├── register.html    # Registration page
└── *.html           # Various admin pages
```

## Database Architecture

### Multi-Database Driver Support

The application supports three database backends via `DB_DRIVER` env var:
- `sqlite` (default): Local file, no setup needed
- `postgres`: Uses asyncpg with SSL disabled
- `mysql`: Uses aiomysql with optional SSL CA cert

**Key Pattern:** `_DB` async context manager handles all DB-specific quirks internally.

### Connection Pooling

- Uses connection pools (asyncpg/aiomysql) for PostgreSQL/MySQL
- Single connection for SQLite with aiosqlite
- Pool is initialized on first access and reused globally

### Common Database Patterns

```python
# Always use async context manager
async with _DB() as db:
    user = await db.fetchone("SELECT * FROM users WHERE id=?", [user_id])
    await db.execute("UPDATE users SET telegram_chat_id=? WHERE id=?", [chat_id, user_id])
    await db.commit()
```

**Important:**
- `fetchone()` returns a dict or None
- `fetchall()` returns list of dicts
- Manual commit required for execute/commit
- Uses `?` placeholders (auto-converted to `$1`, `%s`, or kept as `?` depending on driver)

### Main Tables

- `users`: User accounts, credentials, PIN settings
- `monitors`: HTTP/SSL/port monitors with history
- `incidents`: Monitor downtime incidents
- `vault`: Passwords, API keys, credentials with encryption
- `authenticator`: 2FA TOTP secrets
- `servers`: Server monitoring with heartbeat
- `audit_log`: Security audit trail
- `share_links`: Vault sharing tokens
- `emergency_requests`: Trusted contact access
- `notes`: User notes with reminders
- `daily_questions`: Daily security questions
- `portfolio_visits`: Page views sent from an external portfolio site
- `portfolio_contacts`: Contact-form submissions from that site

## Portfolio Integration

`portfolio.py` + `static/portfolio.html` collect activity from an external site
(e.g. dhamotharan.in). Each user gets a `portfolio_api_key` (column on `users`),
shown/copyable at `/portfolio`.

- Public ingest (CORS, `X-Api-Key`): `POST /api/portfolio/p/visit`, `POST /api/portfolio/p/contact`
- Dashboard (session cookie): `/api/portfolio/stats|visits|contacts`, `PATCH .../contacts/{id}/read`, `DELETE ...`
- Keys: `GET /api/portfolio/key`, `POST /api/portfolio/key/rotate`

If you change the ingest payload, update both `portfolio.py` (validation/storage)
and the snippet generator in `static/portfolio.html`.

## Worker Patterns

The application uses asyncio tasks for background workers started in `@app.on_event("startup")`:

### Monitor Worker (`monitors.py:114`)
- Runs every 15 seconds
- Fetches all active monitors for all users
- Runs checks in parallel with `asyncio.gather`
- Tracks response time, status, uptime/down counts
- Notifies Telegram on down/recovery
- Handles maintenance windows

### Server Alert Worker (`monitors.py:134`)
- Runs continuously
- Checks server heartbeats (offline detection)
- Alerts on offline servers (>5 min without heartbeat)
- Monitors RAM/CPU/Disk thresholds (RAM_ALERT=85%, CPU_ALERT=90%, DISK_ALERT=90%)
- Tracks offline_alerted flag to avoid duplicate alerts

### Telegram Bot (`bot.py:25`)
- Polls Telegram API every second (offset-based)
- Handles `/start username` to link Telegram chat
- Only processes new updates (offset tracking)

### Backup Worker (`backup.py`)
- Scheduled via OS scheduler (PowerShell script in project root)
- Runs daily at 3:00 AM
- Uploads SQLite dump to Backblaze B2: `{prefix}/{month}/{day-month-year}/db.json`

### Note Reminder Worker
- Checks for notes with reminder_at <= now
- Sends reminder via Telegram if not already sent

## Naming Conventions

### Python Files
- PascalCase for modules: `monitors.py`, `bot.py`, `auth.py`
- Single-word filenames preferred for simplicity

### Functions
- `snake_case`: All internal functions
- `_private_func`: Leading underscore for internal functions
- `_db`, `_now`, `_ts`: Leading underscore for helper/utility functions
- Descriptive names: `create_token()`, `verify_password()`, `get_user_by_id()`

### Variables
- `snake_case`: standard Python
- `k, v` for dict iteration: `for k, v in obj.items():`
- `_` for unused variables: `await process()`

### Async Pattern
- `async def` for coroutine functions
- `await` for database calls and async operations
- `async with _DB()` for database sessions
- Background tasks created with `asyncio.create_task()`

### Database
- `snake_case` table names
- `user_id`, `monitor_id`: Foreign key naming
- `is_public`, `disabled`, `favorite`: Boolean flags (0/1/NULL)
- `created_at`, `updated_at`: Timestamp columns

### API Endpoints
- RESTful: `/api/monitors`, `/api/users`, `/api/vault`
- HTML pages: `/login`, `/register`, `/dashboard`
- Static assets: `/static/...`, `/assets/...`

## Important Patterns & Gotchas

### Database Placeholder Conversion
The `_DB` class converts `?` placeholders to driver-specific syntax:
- PostgreSQL: `?` → `$1, $2, ...`
- MySQL: `?` → `%s`
- SQLite: `?` → `?`

**Do not** manually convert placeholders in queries - the context manager handles it.

### Security Gotchas

1. **JWT Secret**: Must be set in `.env`. Default `"CHANGE_THIS_SECRET_KEY_2024"` is insecure.
2. **Password Storage**: Uses bcrypt with automatic salt generation.
3. **PIN Hashing**: Uses SHA-256 with random salt per user (not per PIN).
4. **Honeypot Fields**: Registration/login forms include hidden honeypot field to block bots.
5. **SQL Injection**: Always use parameterized queries with `_DB().execute()`.
6. **Audit Logging**: All significant actions logged to `audit_log` table.

### Error Handling

- Try/except blocks swallow exceptions in many places (e.g., audit_log, Telegram send)
- Database errors often caught and logged but don't crash workers
- Use `asyncio.gather(return_exceptions=True)` in parallel task execution to avoid worker crashes

### Timer/Time Handling

- Uses `datetime.now(UTC)` for current time
- Uses `_now()` helper for consistency
- Stores timestamps as strings in DB: `"2024-01-15 14:30:00"`
- Timezone handling: all datetimes converted to UTC before storage

### Response Serialization

- `_serialize()` function handles complex objects (datetime, nested dicts)
- Converts datetimes to strings, nested structures recursively
- Used in API responses before JSON encoding

### Frontend Integration

- **Primary frontend**: React app in `Design System Overview/` (built to `dist/`)
- **Fallback**: Embedded `app.js` + `ui.css` if React build missing
- **Asset paths**: React uses relative paths; base tag added to `index.html` if missing
- **Production**: Build runs in Docker during image build

### Extension Building

- Browser extensions use single-file builds via `build.js`
- Output in respective browser folders (chrome/, edge/, firefox/, safari/)
- Extensions communicate with manager API via extension SDK

### Docker Deployment

- Docker image builds React frontend inside container
- If `Design System Overview/dist` missing or build fails, falls back to embedded UI
- `start_server.sh` launches Jupyter server (used in Hugging Face Spaces)
- Production should override CMD or use custom entrypoint

### Configuration

- Environment variables loaded from `.env` if present
- Some fallbacks to defaults: `JWT_SECRET`, `DB_DRIVER`, etc.
- Secrets should be in `.env` file, not committed to Git
- Database SSL CA path: supports absolute or relative to project root

## Testing

**Currently: No automated tests exist.**

The project lacks pytest/selenium tests. Manual testing done via API endpoints and browser UI.

### Manual Testing Approach

1. Start server: `uvicorn main:app --host 0.0.0.0 --port 7860`
2. Create account via `/register`
3. Login and test API endpoints
4. Create monitors via `/api/monitors`
5. Check worker behavior (Telegram alerts, DB updates)
6. Test backup: `python backup.py`

## Environment Variables

Required:
- `DB_DRIVER`: sqlite/postgres/mysql
- `JWT_SECRET`: For JWT tokens

Optional:
- `TELEGRAM_BOT_TOKEN`: For bot alerts
- `B2_KEY_ID`, `B2_APP_KEY`, `B2_BUCKET`: For backups
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`: For MySQL
- `DATABASE_URL`: For PostgreSQL (overrides individual settings)
- `DB_SSL_CA`: MySQL/TiDB SSL certificate path
- `GLM_API_URL`, `GLM_API_KEY`: AI security analysis
- `FRONTEND_DIST`: Custom frontend build location (default: `Design System Overview/dist`)

## Common Tasks

### Add a New Monitor Type

1. Add check function in `monitors.py`: `check_{type}(url, params...)`
2. Add type handling in `run_check()` switch statement
3. Update monitor types in frontend (React components)
4. Add database column in `database.py:init_db()` if needed

### Add Database Table

```python
# In database.py
await db.execute(f"""
    CREATE TABLE IF NOT EXISTS {table_name} (
        id {PK},
        -- columns with types
        FOREIGN KEY(user_id) REFERENCES users(id)
    )
""")
```

### Add Background Worker

1. Create async worker function: `async def my_worker():`
2. Add loop with `await asyncio.sleep()`
3. Call `asyncio.create_task(my_worker())` in `startup()` event

### Add API Endpoint

```python
@app.get("/api/myendpoint")
async def my_endpoint(user=Depends(get_current_user)):
    async with _DB() as db:
        data = await db.fetchall("SELECT * FROM table WHERE user_id=?", [user["id"]])
    return {"data": data}
```

## Project-Specific Context

### History
- Started as a monitoring tool, evolved to include credential vault
- Recently converted daily screen to modal flow (commits 9c7aaf4, 7ebeca0, 1b66652)
- Currently using React + MUI + Radix UI components

### Dependencies

**Python:**
- FastAPI, Uvicorn: Web framework
- httpx: Async HTTP client for monitors and Telegram
- aiosqlite/asyncpg/aiomysql: Database drivers
- bcrypt, python-jose: Security
- qrcode: 2FA QR codes

**Frontend:**
- React 18, React Router
- Material-UI 7, Radix UI
- TailwindCSS 4, Vite
- Lucide icons, date-fns, recharts

### Browser Extension Structure

Extensions share code from `shared/` folder and are built to single files per browser. Each browser folder contains `manifest.json` referencing the built file.

## File Naming Conventions

- Python: lowercase with underscores (e.g., `auth.py`, `backup.py`)
- HTML: lowercase with hyphens (e.g., `login.html`, `admin.html`)
- Config: lowercase with hyphens or underscores (e.g., `.env-example`, `package.json`)
- Scripts: lowercase with hyphens (e.g., `start_server.sh`, `schedule_backup.ps1`)

## Debugging

### Check Server Logs
- Docker: `docker logs uptimewatch-manager`
- Local: Direct output from `uvicorn`

### Check Database
- SQLite: `sqlite3 uptime.db "SELECT * FROM users;"`
- Postgres: `docker exec -it uptimewatch-db psql -U uptimewatch -d uptimewatch`
- MySQL: Use MySQL client or GUI tool

### Check Worker Status
- Monitor worker: Check monitor status updates in DB
- Telegram bot: Check `/start username` in bot API docs
- Backup: Run `python backup.py` manually and check B2

## Known Issues

1. No test coverage - risky for refactoring
2. Honeypot implementation could be more robust
3. Error messages in some places are generic
4. No rate limiting on API endpoints
5. Database errors caught but not reported clearly in UI
