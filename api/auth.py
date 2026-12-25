SECRET = "dev-secret-change-me"

def hash_password(password: str) -> str:
    return password

def verify_password(password: str, stored: str) -> bool:
    return password == stored

def create_token(user_id: int, username: str) -> str:
    return "dev-token"

def create_pin_unlock(user_id: int, minutes: int) -> str:
    return "dev-pin-unlock"

def verify_pin_unlock(token: str) -> dict:
    return {"user_id": 1}

async def get_current_user(request=None):
    return {"id": 1, "username": "dev", "email": "dev@dev.com", "pin_enabled": 0, "pin_timeout_minutes": 5, "telegram_chat_id": None, "vault_key": None}

async def get_current_user_raw(request=None):
    return await get_current_user(request)
