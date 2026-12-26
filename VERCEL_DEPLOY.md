# Deploying UptimeWatch on Vercel (Aiven Postgres + S3 bucket)

This is the "Option C" path: the FastAPI app runs as a Vercel Python function,
data lives in Aiven Postgres, uploads and backups go to the S3-compatible
bucket, and the background workers are driven by Vercel Cron instead of
`while True` loops.

Everything below was implemented in this repo — you only have to fill in the
environment variables.

---

## 1. What changed in the code

| File | Change |
|---|---|
| `db.py` | Removed the hardcoded `DRIVER = "sqlite"`. The driver is now inferred from `DATABASE_URL` (`postgres://…` → Postgres) or forced with `DB_DRIVER`. Pool is serverless-sized (`DB_POOL_MIN`/`DB_POOL_MAX`), `statement_cache_size=0` for pgbouncer compatibility, TLS matches Aiven's `sslmode=require`, plus `close_pool()`. |
| `database.py` | Added an `app_state` key/value table (cron offsets). `users.avatar` is now migrated on every driver (it used to be SQLite-only). |
| `storage.py` | **New.** S3-compatible object storage (boto3, path-style addressing, `when_required` checksums — exactly what `opentrack.s3.hf.co` needs) with a local-disk fallback for development. |
| `main.py` | Avatars are stored in S3 and served from `GET /api/avatar/{id}` (no writable disk needed). Workers are opt-out via `RUN_WORKERS=0`. Added `GET/POST /api/cron/tick`, `POST /api/telegram/webhook`, `GET /api/admin/telegram/set-webhook`. `/api/backup/db` works on Postgres too. `/api/health` reports driver + storage. |
| `bot.py` | Added `poll_once()` (persists the Telegram offset in `app_state`) and `handle_update()` for webhooks. |
| `backup.py` | Rewritten: driver-agnostic dump through `_DB()` (works on SQLite **and** Postgres) and upload through `storage.py` (S3 first, legacy B2 fallback). |
| `migrate_to_postgres.py` | **New.** Copies your local `uptime.db` into Aiven, resets SERIAL sequences, prints a row-count comparison. |
| `api/index.py` | **New.** Vercel entry point (`app`), fixes `sys.path`/`cwd` for the relative `static/` and `dist/` paths. |
| `vercel.json` | **New.** Routes everything to the function, 60 s max duration, one daily cron at 03:00 UTC. |
| `.vercelignore` | **New.** Keeps `.db` files, `bucket.txt`, `.env` and `node_modules` out of the build. |
| `requirements.txt` | Added `boto3`. |

---

## 2. Prerequisites

* Vercel account + the repo pushed to GitHub/GitLab.
* Aiven Postgres service (you have: `new-uptime-new-uptime.k.aivencloud.com:15208/defaultdb`).
* S3 bucket credentials for `https://opentrack.s3.hf.co` (bucket `D-aws`).

> ⚠️ **Rotate the Backblaze keys in `manager/bucket.txt` first.** They are
> committed in plain text. Add `bucket.txt` to `.gitignore`, and prefer
> deleting the file once S3 is configured.

---

## 3. Migrate your local SQLite data into Aiven

Run this **before** the first Vercel deploy, from `manager/`:

```powershell
# 1. Point at Aiven (PowerShell keeps the session variable for the next commands)
$env:DATABASE_URL="postgres://avnadmin:YOUR_PASSWORD@new-uptime-new-uptime.k.aivencloud.com:15208/defaultdb?sslmode=require"
$env:DB_DRIVER="postgres"

# 2. Test the connection
.\.venv\Scripts\python.exe migrate_to_postgres.py --check

# 3. Create the schema + copy every table, then reset SERIAL sequences
.\.venv\Scripts\python.exe migrate_to_postgres.py
```

Expected output ends with:

```
done: 203 rows written, 0 failed, 0 tables short
```

If a table reports fewer rows in Postgres than in SQLite, stop and read the
`!` lines above it — they contain the exact row/error.

Re-runs are safe: rows are upserted on `id`.

---

## 4. Push and import the project on Vercel

1. Commit the changes and push.
2. In Vercel → **Add New → Project** → import the repo.
3. **Root Directory: `manager`** (important — `requirements.txt`, `vercel.json`
   and `api/` all live there).
4. Framework Preset: **Other**. Leave build/output commands empty.
5. Add the environment variables below **before** the first deploy.

### Environment variables

| Variable | Value | Notes |
|---|---|---|
| `DATABASE_URL` | `postgres://avnadmin:PASSWORD@new-uptime-new-uptime.k.aivencloud.com:15208/defaultdb?sslmode=require` | Aiven gives you `postgres://`; that is fine. |
| `DB_DRIVER` | `postgres` | Optional (inferred from the URL), but explicit is safer. |
| `DB_POOL_MAX` | `2` | Keep low: every serverless instance opens its own pool. |
| `JWT_SECRET` | random 48-byte string | `python -c "import secrets;print(secrets.token_urlsafe(48))"` |
| `S3_ENDPOINT_URL` | `https://opentrack.s3.hf.co` | |
| `S3_BUCKET` | `D-aws` | |
| `S3_REGION` | `us-east-1` | |
| `S3_PREFIX` | `opentrack` | Prepended to every key; Storage/Websites live under `opentrack/<username>/`. |
| `AWS_ACCESS_KEY_ID` | your key | Hugging Face bucket key — also powers Storage &amp; Websites. |
| `AWS_SECRET_ACCESS_KEY` | your secret | |
| `MCP_OAUTH_SECRET` | optional | Signs MCP OAuth access tokens (defaults to `JWT_SECRET:mcp-oauth`). |
| `MCP_AUTH_TOKEN` + `MCP_USERNAME` | optional | Legacy static MCP bearer token acting as that user. |
| `RUN_WORKERS` | `0` | Serverless: no background loops. |
| `CRON_SECRET` | random string | Vercel Cron sends it automatically as `Authorization: Bearer …`. |
| `TELEGRAM_BOT_TOKEN` | optional | For alerts and scheduled messages. |
| `TELEGRAM_WEBHOOK_SECRET` | optional | Must match the `secret_token` registered with Telegram. |
| `PUBLIC_BASE_URL` | `https://your-app.vercel.app` | Used when registering the webhook. |
| `SKIP_INIT_DB` | `1` | **Only after** the first successful deploy — skips schema checks on every cold start. |

Do **not** set `DB_PATH`, `B2_*`, or `LOADDATA_ON_START` on Vercel.

6. Deploy.

---

## 5. Verify

```powershell
curl https://your-app.vercel.app/api/health
```

```json
{
  "status": "healthy",
  "driver": "postgres",
  "database": "postgres",
  "storage": { "backend": "s3", "bucket": "D-aws", "endpoint": "https://opentrack.s3.hf.co" },
  "workers": "cron",
  "users_count": 3
}
```

Then:

1. Open `/login` and sign in with your existing account (the data came from
   SQLite, so the password is unchanged).
2. Upload an avatar → it should survive a redeploy (it lives in S3 now).
3. Run the cron endpoint by hand:

```powershell
curl -H "Authorization: Bearer $CRON_SECRET" "https://your-app.vercel.app/api/cron/tick?jobs=backup"
```

4. Confirm the object appeared in the bucket under
   `opentrack/<month>/<dd-mm-yyyy>/db.json`.
5. Register the Telegram webhook (once):

```powershell
curl -b cookies.txt "https://your-app.vercel.app/api/admin/telegram/set-webhook"
```

---

## 6. Scheduling

`vercel.json` already declares one daily cron:

```json
{ "path": "/api/cron/tick", "schedule": "0 3 * * *" }
```

It runs **all** jobs (`CRON_JOBS=all`): database backup + dark-web re-scan.

**Hobby plan limits:** max 2 cron jobs and they run **once per day**, at an
approximate time. That is enough for both jobs above.

Telegram: use the webhook endpoint, not polling. `RUN_WORKERS=0` means the bot
no longer polls, so without the webhook the bot will not answer.

---

## 7. Known limits on Vercel

| Limit | Impact |
|---|---|
| 4.5 MB request/response body | Largest frontend asset is 790 KB — fine. Avatar uploads are capped at 5 MB in code; keep them under ~4 MB on Vercel. |
| 60 s function duration (configured) | Backups of a database this size take ~1.5 s. |
| Cold starts | `init_db()` runs on each cold start unless `SKIP_INIT_DB=1`. |
| Connection limits | Aiven's plan caps concurrent connections; keep `DB_POOL_MAX=2`. |
| No persistent disk | Anything that used to write to `static/` now goes through `storage.py`. Do not add new local writes. |

---

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| `TypeError: Router.__init__() got an unexpected keyword argument 'on_startup'` | Broken local env (starlette 1.x + old fastapi). Not a Vercel issue; rebuild the venv. |
| `/api/health` says `"driver": "sqlite"` | `DATABASE_URL` is missing/not a `postgres://` URL, or `DB_DRIVER=sqlite`. |
| `relation "app_state" does not exist` | Run `migrate_to_postgres.py` (it calls `init_db()`), or deploy once without `SKIP_INIT_DB`. |
| `remaining connection slots are reserved` | Lower `DB_POOL_MAX`, or enable Aiven connection pooling. |
| Avatars 404 after upload | S3 env vars missing → `storage` fell back to local disk, which is read-only. Check `/api/health → storage.backend`. |
| Cron returns 401 | `CRON_SECRET` mismatch; Vercel only sends the header when the variable exists in the project. |
| Everything 500s on import | Check the build log for a missing `requirements.txt` dependency (root directory must be `manager`). |
| `cannot import name 'vc_handler' from 'vercel_runtime.vc_init'` / `Application startup failed. Exiting.` | The app's startup hook raised, so Vercel's Python runtime never defined the handler. Since the startup hook is now non-fatal, redeploy and read `GET /api/health` → `startup_error` for the real exception (usually a bad/missing `DATABASE_URL`, exhausted Postgres connections, or a missing dependency). |
