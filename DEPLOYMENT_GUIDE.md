# Quick Deployment Guide for Hugging Face

## What's Fixed
✅ Startup timeout issue (30 min limit)
✅ Database connection errors
✅ Login failures due to missing columns
✅ Better error logging for diagnostics

## Files to Deploy
Deploy these files to Hugging Face:
1. `manager/db.py`
2. `manager/database.py`
3. `manager/main.py`
4. `manager/backup.py` (unchanged, but fixes apply)

## Environment Variables (Hugging Face Settings)

### General Settings
```yaml
DB_DRIVER: sqlite
DB_PATH: /tmp/uptimewatch/uptime.db
JWT_SECRET: your-secret-key-here-change-in-production
```

### Optional Settings
```yaml
TELEGRAM_BOT_TOKEN: # Optional
B2_KEY_ID: # Optional
B2_APP_KEY: # Optional
B2_BUCKET: # Optional
B2_PATH_PREFIX: opentrack
```

## Steps to Deploy

### 1. Commit Changes Locally
```bash
cd manager
git add db.py database.py main.py
git commit -m "fix: hugging face startup timeout and database connection issues"
```

### 2. Push to Hugging Face
```bash
git push origin master
```

### 3. Wait for Build
- Hugging Face will automatically build and deploy
- Watch the Space logs in Hugging Face UI

### 4. Verify Deployment
Open these URLs in your browser:
1. Health check: `https://your-space.hf.space/api/health`
2. Login: `https://your-space.hf.space/login`

## Expected Startup Logs

You should see:
```
INFO:     Started server process [7]
INFO:     Waiting for application startup.
[DB] Initializing database with driver: sqlite
[DB] Users table created or already exists
INFO:     Application startup complete.
INFO:     Uvicorn running on http://0.0.0.0:7860
```

Then after ~10 seconds, you'll see:
```
[backup] uploaded: opentrack/july/17-07-2026/db.json (X bytes)
```

## If It Still Times Out

### Option 1: Disable Backup Worker (Recommended for testing)
In `main.py`, comment out these two lines (around line 47):
```python
# asyncio.create_task(backup_worker())  # Comment out
# asyncio.create_task(dark_web_worker())  # Comment out
```

### Option 2: Check Database Path
Make sure `DB_PATH=/tmp/uptimewatch/uptime.db` is set in Hugging Face settings.
Use `/tmp` directory for writable path.

### Option 3: Check Logs
In Hugging Face Space logs, look for:
- `[DB] Initializing database with driver: sqlite` - If missing, DB driver issue
- `[LOGIN] Successful login for user: ...` - If missing, login issue
- `[backup] uploaded: ...` - If missing, backup issue

## Common Login Issues

### Issue: "Invalid credentials" on correct password
**Check**: Space logs for `[LOGIN]` messages

### Issue: "Account disabled" 
**Check**: User is not disabled in database

### Issue: "Internal Server Error"
**Check**: Space logs for database errors

## Database Health Check

After deployment, visit:
```
https://your-space.hf.space/api/health
```

Expected response:
```json
{
  "status": "healthy",
  "driver": "sqlite",
  "database": "/tmp/uptimewatch/uptime.db",
  "users_count": 2
}
```

If you see `"status": "unhealthy"`, check the error message.

## Troubleshooting

### Hugging Face Space not starting
1. Check if database path is writable: `DB_PATH=/tmp/uptimewatch/uptime.db`
2. Check if JWT_SECRET is set
3. Check Space logs for errors

### Login not working
1. Verify you have a user in database
2. Check Space logs for `[LOGIN]` messages
3. Test health endpoint to ensure DB is connected

### Backup worker hanging
1. Disable backup worker temporarily (see Option 1 above)
2. Or ensure B2 credentials are valid
3. Or use a different backup strategy

## After Fix is Working

Once you see the space successfully starting and login working:

1. Test all features:
   - Register new user
   - Login/logout
   - Monitor management
   - Vault management

2. Check logs regularly for errors

3. Consider enabling backup worker once stable:
   - Uncomment backup/dark_web worker lines
   - Set B2 credentials if desired
   - Monitor first backup execution

## Support

If issues persist:
1. Check the Space logs in Hugging Face UI
2. Review `FIX_SUMMARY.md` for detailed information
3. Check error logs in Space

## Summary

**Key Fixes:**
- ✅ Fixed blocking backup worker
- ✅ Fixed missing database columns
- ✅ Added health check endpoint
- ✅ Improved error logging
- ✅ Added login diagnostics

**Expected Result:**
- Space starts within ~15 seconds
- Health check returns healthy
- Login works with any registered user
- All workers run without blocking
