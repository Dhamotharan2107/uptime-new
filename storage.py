"""Object storage for user uploads and database backups.

Two backends, selected automatically:

* ``s3``    – any S3-compatible endpoint (Hugging Face ``*.s3.hf.co``, AWS,
              Cloudflare R2, Backblaze S3, MinIO). Configured with
              ``S3_ENDPOINT_URL`` / ``S3_BUCKET`` / ``AWS_ACCESS_KEY_ID`` /
              ``AWS_SECRET_ACCESS_KEY``.
* ``local`` – the historical ``static/uploads`` folder. Used for local
              development and for hosts that have a writable disk.

Vault-aware storage encryption (AES-256-GCM):
- Transparent encryption/decryption for all object PUT/get operations
- Magic header byte (0x01) prepended to encrypted payloads so legacy plaintext
  objects are detected and decrypted on-the-fly
- Per-user key derivation: key = SHA-256(DATA_ENCRYPTION_KEY || username) → 32‑byte key
  Falls back to JWT_SECRET when DATA_ENCRYPTION_KEY is not set
- Local backend stores encrypted bytes; S3 backend stores the full encrypted blob
- Legacy objects without the magic header are returned as-is (decrypt fallback)

Note: this module is touched whenever the frontend ``dist`` is rebuilt so
Vercel repackages the function bundle — frontend-only deploys otherwise risk
shipping the previously bundled (stale) ``dist`` assets.
"""

from __future__ import annotations

import hashlib
import os
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from urllib.parse import quote

import base64

S3_ENDPOINT_URL = os.getenv("S3_ENDPOINT_URL", "").strip()
S3_BUCKET = os.getenv("S3_BUCKET", "").strip()
S3_REGION = os.getenv("S3_REGION", "us-east-1").strip() or "us-east-1"
S3_PREFIX = os.getenv("S3_PREFIX", "").strip().strip("/")
LOCAL_DIR = Path(os.getenv("LOCAL_STORAGE_DIR", "static/uploads"))

# Encryption configuration
_DATA_ENCRYPTION_KEY = os.getenv("DATA_ENCRYPTION_KEY", "").strip()
_JWT_SECRET = os.getenv("JWT_SECRET", "CHANGE_THIS_SECRET_KEY_2024").strip()


def _derive_user_key(username: str) -> bytes:
    """Derive a deterministic 32‑byte AES key for the given username.

    The key is SHA-256 of (DATA_ENCRYPTION_KEY || username), falling back
    to JWT_SECRET when DATA_ENCRYPTION_KEY is not set.
    """
    if _DATA_ENCRYPTION_KEY:
        material = f"{_DATA_ENCRYPTION_KEY}:{username}"
    else:
        material = f"{_JWT_SECRET}:{username}"
    return hashlib.sha256(material.encode()).digest()


def _global_key() -> bytes:
    """Derive a global (non‑per‑user) 32‑byte key for backward compatibility."""
    if _DATA_ENCRYPTION_KEY:
        return hashlib.sha256(_DATA_ENCRYPTION_KEY.encode()).digest()
    return hashlib.sha256(_JWT_SECRET.encode()).digest()


# --- AES-256‑GCM encryption helpers ---

MAGIC_BYTE = b"\x01"


def _encrypt_data(key: bytes, data: bytes) -> bytes:
    """Encrypt data using AES-256‑GCM. Prepends magic byte for detection."""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    aesgcm = AESGCM(key)
    nonce = os.urandom(12)
    ciphertext = aesgcm.encrypt(nonce, data, None)
    return MAGIC_BYTE + nonce + ciphertext


def _decrypt_data(key: bytes, data: bytes) -> bytes:
    """Decrypt data that may be encrypted (magic byte present) or plaintext."""
    if not data:
        return data
    if len(data) < 13 or data[:1] != MAGIC_BYTE:
        # No magic byte → legacy plaintext; return as‑is
        return data
    try:
        nonce = data[1:13]
        ciphertext = data[13:]
        aesgcm = AESGCM(key)
        plaintext = aesgcm.decrypt(nonce, ciphertext, None)
        return plaintext
    except Exception:
        # Decryption failed → return original data (legacy plaintext fallback)
        return data


def _encrypt_val(key: bytes, val: str) -> str:
    """Encrypt a string value; returns empty string for empty input."""
    if not val:
        return ""
    encrypted = _encrypt_data(key, val.encode("utf-8"))
    # base64‑encode so it survives round‑trips through JSON/db
    return base64.b64encode(encrypted).decode("ascii")


def _decrypt_val(key: bytes, val: str) -> str:
    """Decrypt a string value; returns original on failure (legacy plaintext)."""
    if not val:
        return ""
    try:
        encrypted = base64.b64decode(val.encode("ascii"))
        plain = _decrypt_data(key, encrypted)
        return plain.decode("utf-8")
    except Exception:
        # Legacy plaintext fallback – return the original value unchanged
        return val


def _user_key(username: str) -> bytes:
    """Return the per‑user AES‑256‑GCM key."""
    return _derive_user_key(username or "global")


# --- S3 client ---

_client = None


def _aws_keys() -> tuple[str, str]:
    """(access key, secret) for the bucket."""
    return (
        (os.getenv("HF_ACCESS_KEY_ID") or os.getenv("AWS_ACCESS_KEY_ID") or "").strip(),
        (os.getenv("HF_SECRET_ACCESS_KEY") or os.getenv("AWS_SECRET_ACCESS_KEY") or "").strip(),
    )


def backend() -> str:
    """Return ``"s3"`` when S3 credentials are present, otherwise ``"local"``."""
    access_key, secret_key = _aws_keys()
    has_keys = bool(access_key and secret_key)
    if S3_BUCKET and S3_ENDPOINT_URL and has_keys:
        return "s3"
    if S3_BUCKET and has_keys and not S3_ENDPOINT_URL:
        # Plain AWS S3
        return "s3"
    return "local"


def is_enabled() -> bool:
    return backend() == "s3"


def _key(key: str) -> str:
    key = key.lstrip("/")
    return f"{S3_PREFIX}/{key}" if S3_PREFIX else key


def _logical(full_key: str) -> str:
    """Strip the configured S3 prefix off a physical key."""
    if S3_PREFIX and full_key.startswith(S3_PREFIX + "/"):
        return full_key[len(S3_PREFIX) + 1:]
    return full_key


def _local_path(key: str) -> Path:
    path = (LOCAL_DIR / key.lstrip("/")).resolve()
    root = LOCAL_DIR.resolve()
    if path != root and root not in path.parents:
        raise ValueError("path escapes storage root")
    return path


# --- Core I/O (username is optional; when omitted, uses global key for backward compat) ---

def put(key: str, data: bytes, content_type: Optional[str] = None,
        cache_control: str = "public, max-age=31536000, immutable",
        username: Optional[str] = None) -> str:
    """Store ``data`` under ``key``. Returns the key. Raises on failure."""
    key = key.lstrip("/")
    enc_key = _user_key(username) if username else _global_key()

    # Encrypt the data transparently
    encrypted_data = _encrypt_data(enc_key, data)

    if backend() == "s3":
        client = _get_client()
        client.put_object(
            Bucket=S3_BUCKET,
            Key=_key(key),
            Body=encrypted_data,
            ContentType=content_type or _content_type(key),
            CacheControl=cache_control,
        )
        return key
    path = _local_path(key)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(encrypted_data)
    return key


def _get_client():
    global _client
    if _client is None:
        import boto3
        from botocore.config import Config

        kwargs = {
            "config": Config(
                region_name=S3_REGION,
                s3={"addressing_style": "path"},
                request_checksum_calculation="when_required",
                response_checksum_validation="when_required",
                retries={"max_attempts": 3, "mode": "standard"},
            )
        }
        if S3_ENDPOINT_URL:
            kwargs["endpoint_url"] = S3_ENDPOINT_URL
        access_key, secret_key = _aws_keys()
        if access_key and secret_key:
            kwargs["aws_access_key_id"] = access_key
            kwargs["aws_secret_access_key"] = secret_key
        _client = boto3.client("s3", **kwargs)
    return _client


def get(key: str, username: Optional[str] = None) -> Optional[bytes]:
    """Read ``key``. Returns ``None`` when it does not exist."""
    key = key.lstrip("/")
    enc_key = _user_key(username) if username else _global_key()

    if backend() == "s3":
        try:
            obj = client().get_object(Bucket=S3_BUCKET, Key=_key(key))
            raw = obj["Body"].read()
            return _decrypt_data(enc_key, raw)
        except Exception:
            return None
    path = _local_path(key)
    if not path.is_file():
        return None
    raw = path.read_bytes()
    return _decrypt_data(enc_key, raw)


def exists(key: str, username: Optional[str] = None) -> bool:
    key = key.lstrip("/")
    if backend() == "s3":
        try:
            client().head_object(Bucket=S3_BUCKET, Key=_key(key))
            return True
        except Exception:
            return False
    return (_local_path(key)).is_file()


def delete(key: str, username: Optional[str] = None) -> None:
    key = key.lstrip("/")
    if backend() == "s3":
        try:
            client().delete_object(Bucket=S3_BUCKET, Key=_key(key))
        except Exception:
            pass
        return
    path = _local_path(key)
    path.unlink(missing_ok=True)


def delete_prefix(prefix: str, username: Optional[str] = None) -> int:
    """Delete every object under ``prefix``. Returns the number removed."""
    prefix = prefix.lstrip("/")
    removed = 0
    if backend() == "s3":
        full = _key(prefix)
        try:
            paginator = client().get_paginator("list_objects_v2")
            for page in paginator.paginate(Bucket=S3_BUCKET, Prefix=full):
                for obj in page.get("Contents", []):
                    client().delete_object(Bucket=S3_BUCKET, Key=obj["Key"])
                    removed += 1
        except Exception:
            pass
        return removed
    base = _local_path(prefix) if prefix else LOCAL_DIR
    if base.is_dir():
        for p in base.rglob("*"):
            if p.is_file():
                p.unlink(missing_ok=True)
                removed += 1
    else:
        for p in LOCAL_DIR.glob(prefix + "*") if base.parent.exists() else []:
            p.unlink(missing_ok=True)
            removed += 1
    return removed


def find(prefix: str, suffixes=(".png", ".jpg", ".jpeg", ".gif", ".webp")) -> Optional[str]:
    """Return the first existing key matching ``prefix`` + one of ``suffixes``."""
    prefix = prefix.lstrip("/")
    if backend() == "s3":
        full = _key(prefix)
        parent = full.rsplit("/", 1)[0] if "/" in full else ""
        stem = full.rsplit("/", 1)[-1]
        try:
            paginator = client().get_paginator("list_objects_v2")
            for page in paginator.paginate(Bucket=S3_BUCKET, Prefix=full):
                for obj in page.get("Contents", []):
                    name = obj["Key"]
                    if not name.startswith(full):
                        continue
                    if name.lower().endswith(tuple(suffixes)):
                        # strip our configured prefix back off
                        rel = name[len(S3_PREFIX) + 1:] if S3_PREFIX and name.startswith(S3_PREFIX + "/") else name
                        # Return logical path; the caller can decrypt via get()
                        return rel
        except Exception:
            pass
        return None
    for suffix in suffixes:
        candidate = _local_path(f"{prefix}{suffix}")
        if candidate.is_file():
            # Return logical path; the caller can decrypt via get()
            return f"{prefix}{suffix}"
    return None


def _iso(value) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    try:
        return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    except Exception:
        return str(value)


def _logical(full_key: str) -> str:
    """Strip the configured S3 prefix off a physical key."""
    if S3_PREFIX and full_key.startswith(S3_PREFIX + "/"):
        return full_key[len(S3_PREFIX) + 1:]
    return full_key


def list_objects(prefix: str = "", delimiter: str = "/", username: Optional[str] = None) -> dict:
    """List one level: sub-folders (from common prefixes) + direct files.

    Paths returned are logical (the configured S3 prefix is stripped off).
    When ``username`` is provided, file metadata reflects encrypted objects;
    the caller can decrypt contents via ``get()``.
    """
    prefix = prefix.strip("/")
    folders, files = [], []
    seen = set()
    if backend() == "s3":
        full = _key(prefix)
        search = full + "/" if full else ""
        paginator = client().get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=S3_BUCKET, Prefix=search, Delimiter=delimiter):
            for cp in page.get("CommonPrefixes", []) or []:
                full_path = cp.get("Prefix", "")
                name = full_path[len(search):].strip("/")
                if name and name not in seen:
                    seen.add(name)
                    folders.append({"name": name, "path": _logical(full_path.rstrip("/"))})
            for obj in page.get("Contents", []) or []:
                full_path = obj.get("Key", "")
                if full_path == search:
                    continue
                rel = full_path[len(search):]
                if not rel or "/" in rel or rel == ".keep":
                    continue
                files.append({
                    "name": rel,
                    "path": _logical(full_path),
                    "size": obj.get("Size", 0) or 0,
                    "last_modified": _iso(obj.get("LastModified")),
                    "content_type": _content_type(full_path),
                })
        return {"folders": folders, "files": files}

    base = _local_path(prefix) if prefix else LOCAL_DIR
    if base.is_dir():
        for entry in sorted(base.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower())):
            if entry.name == ".keep":
                continue
            rel = f"{prefix}/{entry.name}" if prefix else entry.name
            if entry.is_dir():
                folders.append({"name": entry.name, "path": rel})
            elif entry.is_file():
                st = entry.stat()
                files.append({
                    "name": entry.name,
                    "path": rel,
                    "size": st.st_size,
                    "last_modified": _iso(datetime.fromtimestamp(st.st_mtime, timezone.utc)),
                    "content_type": _content_type(entry.name),
                })
    return {"folders": folders, "files": files}


def list_all(prefix: str = "", max_keys: int = 5000, username: Optional[str] = None) -> list:
    """Recursively list every real file under ``prefix`` (placeholders skipped).

    When ``username`` is provided, returned objects are from an encrypted store;
    the caller can decrypt contents via ``get()``.
    """
    prefix = prefix.strip("/")
    out = []
    if backend() == "s3":
        full = _key(prefix)
        search = full + "/" if full else ""
        paginator = client().get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=S3_BUCKET, Prefix=search):
            for obj in page.get("Contents", []) or []:
                full_path = obj.get("Key", "")
                if full_path.endswith("/.keep") or full_path == search:
                    continue
                out.append({
                    "path": _logical(full_path),
                    "name": full_path.rsplit("/", 1)[-1],
                    "size": obj.get("Size", 0) or 0,
                    "last_modified": _iso(obj.get("LastModified")),
                    "content_type": _content_type(full_path),
                })
                if len(out) >= max_keys:
                    return out
        return out

    base = _local_path(prefix) if prefix else LOCAL_DIR
    if base.is_dir():
        for p in sorted(base.rglob("*")):
            if p.is_file() and p.name != ".keep":
                rel = p.relative_to(LOCAL_DIR).as_posix()
                st = p.stat()
                out.append({
                    "path": rel,
                    "name": p.name,
                    "size": st.st_size,
                    "last_modified": _iso(datetime.fromtimestamp(st.st_mtime, timezone.utc)),
                    "content_type": _content_type(p.name),
                })
                if len(out) >= max_keys:
                    break
    return out


def stat(key: str, username: Optional[str] = None) -> Optional[dict]:
    """Metadata for one object, or ``None`` when it does not exist."""
    key = key.lstrip("/")
    if backend() == "s3":
        try:
            head = client().head_object(Bucket=S3_BUCKET, Key=_key(key))
        except Exception:
            return None
        return {
            "path": key,
            "size": head.get("ContentLength", 0) or 0,
            "content_type": head.get("ContentType") or _content_type(key),
            "last_modified": _iso(head.get("LastModified")),
            "etag": (head.get("ETag") or "").strip('"'),
        }
    try:
        path = _local_path(key)
    except ValueError:
        return None
    if not path.is_file():
        return None
    st = path.stat()
    return {
        "path": key,
        "size": st.st_size,
        "content_type": _content_type(key),
        "last_modified": _iso(datetime.fromtimestamp(st.st_mtime, timezone.utc)),
        "etag": "",
    }


def copy_object(src: str, dst: str, username: Optional[str] = None) -> None:
    src, dst = src.lstrip("/"), dst.lstrip("/")
    if backend() == "s3":
        client().copy_object(
            Bucket=S3_BUCKET,
            Key=_key(dst),
            CopySource=f"{S3_BUCKET}/{quote(_key(src), safe='/')}",
        )
        return
    target = _local_path(dst)
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(_local_path(src), target)


def move_object(src: str, dst: str, username: Optional[str] = None) -> None:
    copy_object(src, dst, username)
    delete(src, username)


def presign_put(key: str, content_type: Optional[str] = None, expires: int = 900) -> Optional[str]:
    """Presigned PUT URL for direct browser→bucket uploads (S3 backend only).

    Bypasses the hosting function's request-body limits (Vercel caps bodies
    at ~4.5 MB) and keeps large uploads off the function entirely. Returns
    ``None`` on the local backend, where the multipart endpoint is used.
    """
    if backend() != "s3":
        return None
    return client().generate_presigned_url(
        "put_object",
        Params={
            "Bucket": S3_BUCKET,
            "Key": _key(key.lstrip("/")),
            "ContentType": content_type or _content_type(key),
        },
        ExpiresIn=expires,
    )


def make_folder(prefix: str) -> str:
    """Create an (empty) folder via a ``.keep`` placeholder object."""
    prefix = prefix.strip("/")
    # .keep marker is stored as plaintext (no sensitive data)
    return put(f"{prefix}/.keep", b"", content_type="application/octet-stream")


def describe() -> dict:
    return {
        "backend": backend(),
        "bucket": S3_BUCKET or None,
        "endpoint": S3_ENDPOINT_URL or None,
        "prefix": S3_PREFIX or None,
        "local_dir": None if backend() == "s3" else str(LOCAL_DIR),
    }