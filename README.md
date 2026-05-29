# UptimeWatch Manager

A self-hosted uptime monitoring and security management platform. Monitor websites and servers, store credentials, manage TOTP authenticators, and receive instant Telegram alerts — all from a single PWA.

---

## Features

### Uptime Monitoring
- **HTTP/HTTPS** — status code, keyword match, custom headers, GET/HEAD method
- **SSL certificates** — expiry tracking with day-count alerts
- **TCP/UDP ports** — latency measurement
- **DNS resolution** — A-record checks
- **Ping** — ICMP reachability
- Configurable check intervals, maintenance windows, and per-monitor Telegram alerts
- Incident history with root-cause notes and resolution tracking
- Manual "check now" trigger

### Server Agent
- Lightweight bash agent installed on any Linux server with one command:
  ```bash
  curl -sSL https://opentrack-manager.hf.space/install.sh | bash -s YOUR_TOKEN
  ```
- Reports CPU, RAM, disk, running services, and project counts
- Heartbeat-based offline detection with Telegram alerts for CPU/RAM/disk thresholds
- Token-based authentication per server

### Password Vault
- AES-256 (Fernet) encrypted storage per user
- Entry types: Password, API Key, Token, Database, Secret
- Password strength scoring, breach check, and built-in password generator
- Favourite, category, notes, and URL per entry
- Share entries to other users or via WhatsApp
- Secure text share via time-limited tokens
- Master PIN lock with backup codes

### TOTP Authenticator
- Add TOTP secrets manually or via QR scan
- Live 30-second countdown with copy-on-tap
- Import / export (JSON)
- Favourite and category support

### Notes
- Markdown-style notes with reminder notifications via Telegram
- Pin, archive, and tag support

### Security Dashboard
- Composite security score across monitors, vault, and 2FA coverage
- Alerts for weak passwords, old passwords (>180 days), duplicate passwords, missing 2FA
- Full audit log of all user actions
- Emergency access requests with time-delayed approval

### Notifications
- Telegram bot integration — per-user chat ID, per-monitor overrides
- Scheduled Telegram messages
- Test notification endpoint

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.11, FastAPI, Uvicorn |
| Frontend | React 18, TypeScript, Tailwind CSS v4, Vite, PWA |
| Database | SQLite (default) · PostgreSQL · MySQL / TiDB |
| Auth | JWT (python-jose), bcrypt, TOTP (pyotp) |
| Encryption | Fernet (cryptography) |
| Monitoring | httpx, dnspython, asyncio |
| Notifications | Telegram Bot API |
| Container | Docker multi-stage build |

---

## Quick Start

### Docker Compose (PostgreSQL)

```bash
git clone <repo>
cd manager
docker compose up -d
```

The app starts on **port 7860**. Default database: PostgreSQL (`uptimewatch / uptimewatch`).

### Local (SQLite)

```bash
pip install -r requirements.txt
cd "Design System Overview" && npm install --legacy-peer-deps && npm run build && cd ..
uvicorn main:app --host 0.0.0.0 --port 7860
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `JWT_SECRET` | `CHANGE_THIS_SECRET_KEY_2024` | **Change in production.** JWT signing secret |
| `TELEGRAM_BOT_TOKEN` | _(empty)_ | Telegram bot token for notifications |
| `DB_DRIVER` | `sqlite` | `sqlite` · `postgres` · `mysql` |
| `DB_PATH` | `uptime.db` | SQLite file path |
| `DATABASE_URL` | _(empty)_ | Full PostgreSQL connection URL |
| `DB_HOST` | `localhost` | MySQL/TiDB host |
| `DB_PORT` | `4000` | MySQL/TiDB port |
| `DB_USER` | `root` | MySQL/TiDB user |
| `DB_PASSWORD` | _(empty)_ | MySQL/TiDB password |
| `DB_NAME` | `test` | MySQL/TiDB database name |
| `DB_SSL_CA` | _(empty)_ | Path to CA cert for MySQL TLS |
| `FRONTEND_DIST` | `Design System Overview/dist` | Path to built frontend assets |

---

## API Overview

| Group | Endpoints |
|---|---|
| Auth | `POST /api/register` · `POST /api/login` · `GET /logout` |
| Monitors | `GET/POST /api/monitors` · `PUT/DELETE /api/monitors/{id}` · `POST /api/check-now/{id}` |
| Incidents | `GET /api/incidents` · `POST /api/incidents/{id}/resolve` |
| Servers | `GET/POST /api/servers` · `DELETE /api/servers/{id}` · `POST /api/metrics` |
| Vault | `GET/POST /api/vault` · `PUT/DELETE /api/vault/{id}` · `POST /api/vault/{id}/share` |
| Authenticator | `GET/POST /api/authenticator` · `PUT/DELETE /api/authenticator/{id}` |
| Password | `POST /api/password/generate` · `POST /api/password/strength` · `POST /api/password/breach-check` |
| Notes | `GET/POST /api/notes` · `PUT/DELETE /api/notes/{id}` |
| Security | `GET /api/security/summary` · `GET /api/security/alerts` · `GET /api/security/health` |
| PIN / Backup | `POST /api/security/pin/setup` · `POST /api/security/pin/verify` · `POST /api/security/backup-codes` |
| Emergency | `POST /api/emergency/request` · `POST /api/emergency/{id}/approve` |
| Settings | `GET/POST /api/settings` · `POST /api/telegram/test` |
| Public | `GET /api/status/{username}` · `GET /share/{token}` |
| Agent | `GET /install.sh` · `GET /monitor.sh` |

---

## Frontend Pages

| Route | Page |
|---|---|
| `/dashboard` | Security score, monitor summary, recent incidents |
| `/monitors` | Monitor list, add/edit, check history |
| `/servers` | Server agent list, live metrics |
| `/vault` | Password vault with encrypted entries |
| `/authenticator` | TOTP codes with countdown |
| `/notes` | Notes with Telegram reminders |
| `/incidents` | Incident timeline |
| `/activity` | Full audit log |
| `/settings` | Telegram, notifications, account |
| `/profile` | Profile and security settings |
| `/status/:username` | Public status page |

---

## Deployment on HuggingFace Spaces

This project is deployed at **[opentrack/manager](https://huggingface.co/spaces/opentrack/manager)**.

The Dockerfile builds the React frontend in a Node 22 stage, then copies the compiled assets into the Python 3.11 runtime image. No separate build step is needed — just push to the Space.

---

## License

MIT
