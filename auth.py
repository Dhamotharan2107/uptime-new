import bcrypt
from jose import jwt
from datetime import datetime, timedelta, timezone
from fastapi import Depends, HTTPException, Cookie
from typing import Optional
import aiosqlite

SECRET = "CHANGE_THIS_SECRET_KEY_2024"
ALGO = "HS256"
DB = "uptime.db"

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode(), hashed.encode())

def create_token(user_id: int, username: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(days=7)
    return jwt.encode({"sub": str(user_id), "username": username, "exp": expire}, SECRET, algorithm=ALGO)

async def get_current_user(token: Optional[str] = Cookie(None)):
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, SECRET, algorithms=[ALGO])
        user_id = int(payload.get("sub"))
        username = payload.get("username")
    except:
        raise HTTPException(status_code=401, detail="Invalid token")
    async with aiosqlite.connect(DB) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM users WHERE id=?", (user_id,)) as cur:
            user = await cur.fetchone()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return dict(user)
