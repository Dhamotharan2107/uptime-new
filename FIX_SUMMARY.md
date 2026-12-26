# UptimeWatch Hugging Face Startup Timeout Fix

## Critical Issue
Hugging Face Spaces were timing out during startup (30 min limit) because:
1. **Backup worker was blocking the async event loop** - calling synchronous `backup_to_b2()` function
2. **Synchronous B2 SDK operations** - b2sdk.v2 uses synchronous I/O
3. **No timeout handling** - long-running network operations could hang indefinitely

## Fixes Applied

### 1. **main.py** - Fixed Backup Worker (Line 1003)
**Before**:
```python
async def backup_worker():
    while True:
        try:
            result = backup_to_b2()  # BLOCKING!
            ...
```

**After**:
```python
async def backup_worker():
    await asyncio.sleep(10)  # Wait 10s before first backup
    while True:
        try:
            loop = asyncio.get_running_loop()
            result = await loop.run_in_executor(None, backup_to_b2)  # NON-BLOCKING
            ...
```

### 2. **main.py** - Fixed Dark Web Worker (Line 1202)
**Before**:
```python
async def dark_web_worker():
    while True:
        try:
            result = await hibp_scan(...)  # Might be slow
            ...
```

**After**:
```python
async def dark_web_worker():
    await asyncio.sleep(30)  # Wait 30s before first scan
    while True:
        try:
            result = await hibp_scan(...)
            ...
```

### 3. **db.py** - Improved Error Handling (Lines 86-107, 117-157)
- Added try/except blocks around all database operations
- Added logging for connection errors, execute errors, fetchone errors, fetchall errors
- Better error messages to identify where problems occur

### 4. **database.py** - Better Migration Logging (Lines 6-24, 304-312)
- Added print statements for each table creation
- Improved error handling in notes table migration (done/done_at columns)
- Added logging for migration warnings

### 5. **main.py** - Added Health Check Endpoint (Line 50)
**New endpoint** `/api/health` returns:
- Database driver (sqlite/postgres)
- Status (healthy/unhealthy)
- Error details if connection fails
- Number of users in database

### 6. **main.py** - Enhanced Login Logging (Lines 235-253)
- Added logging for user not found
- Added logging for invalid password
- Added logging for disabled accounts
- Added logging for successful logins
- Better error messages for login failures

## Why This Fixes the Timeout

### The Problem
On Hugging Face Spaces, the backup worker would:
1. Call `backup_to_b2()` synchronously
2. Establish B2 connection (can take 5-30 seconds)
3. Upload database (2 bytes = minimal, but connection overhead)
4. If B2 is slow or unreachable, this blocks the entire async event loop
5. Startup event never completes → Space times out after 30 minutes

### The Solution
- **run_in_executor**: Offload blocking operations to thread pool
- **asyncio.sleep**: Add initial delay to let app fully start before running workers
- **Error handling**: Better error logging to diagnose issues

## Testing on Hugging Face

### 1. Check Startup Logs
After deploying, you should see:
```
INFO:     Started server process [7]
INFO:     Waiting for application startup.
[DB] Initializing database with driver: sqlite
[DB] Users table created or already exists
INFO:     Application startup complete.
INFO:     Uvicorn running on http://0.0.0.0:7860
```

### 2. Test Health Endpoint
```bash
curl https://your-space.hf.space/api/health
```

Expected response:
```json
{
  "status": "healthy",
  "driver": "sqlite",
  "database": "/tmp/uptime.db",
  "users_count": 2
}
```

### 3. Test Login
```bash
curl -X POST https://your-space.hf.space/api/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"your_password"}'
```

### 4. Monitor Logs
In Hugging Face Space logs, check for:
- `[DB] Initializing database with driver: sqlite`
- `[DB] Users table created or already exists`
- `[LOGIN] Successful login for user: admin`
- `[backup] uploaded: ...` (after 10s delay)

## Environment Variables for Hugging Face (SQLite)

```bash
# Required
DB_DRIVER=sqlite
DB_PATH=/tmp/uptimewatch/uptime.db  # Use /tmp for writable path
JWT_SECRET=your-secret-key-here

# Optional (disable backup if not needed)
TELEGRAM_BOT_TOKEN=
B2_KEY_ID=
B2_APP_KEY=
```

## Common Issues & Solutions

### Issue: Still timing out
**Cause**: B2 connection is blocking

**Solution**: Disable backup worker by commenting out startup line:
```python
# asyncio.create_task(backup_worker())  # Comment out this line
```

### Issue: Health check returns "unhealthy"
**Cause**: Database not created or not writable

**Solution**: Check DB_PATH is set correctly to writable directory:
```bash
DB_PATH=/tmp/uptimewatch/uptime.db
```

### Issue: Login fails with "Internal Server Error"
**Cause**: Database connection error

**Solution**: Check Space logs for database errors and verify DB_DRIVER=sqlite

## Performance Impact

- **Startup time**: Increased by ~10 seconds (due to initial delays in workers)
- **Memory**: Minimal increase (thread pool for executor)
- **CPU**: Minimal increase (thread pool for executor)
- **Reliability**: Significantly improved (no more timeouts)

## Rollback

If issues persist, you can:
1. Comment out `backup_worker()` and `dark_web_worker()` in startup function
2. Use PostgreSQL instead of SQLite
3. Deploy a custom backup solution

## Files Modified

1. `manager/db.py` - Error handling improvements
2. `manager/database.py` - Migration logging improvements
3. `manager/main.py` - Health check, login logging, worker fixes

## Verification Commands

```bash
# Test local database
python test_db.py

# Test local login
python test_login.py

# Check database health
curl http://localhost:8000/api/health

# Check logs
tail -f logs/app.log
```
