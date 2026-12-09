"""Object storage for user uploads and database backups.

Two backends, selected automatically:

* ``s3``    – any S3-compatible endpoint (Hugging Face ``*.s3.hf.co``, AWS,
              Cloudflare R2, Backblaze S3, MinIO). Configured with
              ``S3_ENDPOINT_URL`` / ``S3_BUCKET`` / ``AWS_ACCESS_KEY_ID`` /
              ``AWS_SECRET_ACCESS_KEY``.
* ``local`` – the historical ``static/uploads`` folder. Used for local
              development and for hosts that have a writable disk.

Vercel's filesystem is read-only, so on Vercel the S3 backend is required.
Nothing here is imported at module load time except ``boto3`` when the S3
backend is actually used.
"""

from __future__ import annotations

import mimetypes
import os
from pathlib import Path
from typing import Optional

S3_ENDPOINT_URL = os.getenv("S3_ENDPOINT_URL", "").strip()
S3_BUCKET = os.getenv("S3_BUCKET", "").strip()
S3_REGION = os.getenv("S3_REGION", "us-east-1").strip() or "us-east-1"
S3_PREFIX = os.getenv("S3_PREFIX", "").strip().strip("/")
LOCAL_DIR = Path(os.getenv("LOCAL_STORAGE_DIR", "static/uploads"))

_client = None


def backend() -> str:
    """Return ``"s3"`` when S3 credentials are present, otherwise ``"local"``."""
    has_keys = bool(os.getenv("AWS_ACCESS_KEY_ID") and os.getenv("AWS_SECRET_ACCESS_KEY"))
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


def client():
    """Lazily create (and cache) the boto3 client."""
    global _client
    if _client is not None:
        return _client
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
    _client = boto3.client("s3", **kwargs)
    return _client


def _content_type(key: str) -> str:
    guessed, _ = mimetypes.guess_type(key)
    return guessed or "application/octet-stream"


def put(key: str, data: bytes, content_type: Optional[str] = None,
        cache_control: str = "public, max-age=31536000, immutable") -> str:
    """Store ``data`` under ``key``. Returns the key. Raises on failure."""
    key = key.lstrip("/")
    if backend() == "s3":
        client().put_object(
            Bucket=S3_BUCKET,
            Key=_key(key),
            Body=data,
            ContentType=content_type or _content_type(key),
            CacheControl=cache_control,
        )
        return key
    path = LOCAL_DIR / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return key


def get(key: str) -> Optional[bytes]:
    """Read ``key``. Returns ``None`` when it does not exist."""
    key = key.lstrip("/")
    if backend() == "s3":
        try:
            obj = client().get_object(Bucket=S3_BUCKET, Key=_key(key))
            return obj["Body"].read()
        except Exception:
            return None
    path = LOCAL_DIR / key
    return path.read_bytes() if path.is_file() else None


def exists(key: str) -> bool:
    key = key.lstrip("/")
    if backend() == "s3":
        try:
            client().head_object(Bucket=S3_BUCKET, Key=_key(key))
            return True
        except Exception:
            return False
    return (LOCAL_DIR / key).is_file()


def delete(key: str) -> None:
    key = key.lstrip("/")
    if backend() == "s3":
        try:
            client().delete_object(Bucket=S3_BUCKET, Key=_key(key))
        except Exception:
            pass
        return
    (LOCAL_DIR / key).unlink(missing_ok=True)


def delete_prefix(prefix: str) -> int:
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
    base = LOCAL_DIR / prefix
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
                        return rel
        except Exception:
            pass
        return None
    for suffix in suffixes:
        candidate = LOCAL_DIR / f"{prefix}{suffix}"
        if candidate.is_file():
            return f"{prefix}{suffix}"
    return None


def describe() -> dict:
    return {
        "backend": backend(),
        "bucket": S3_BUCKET or None,
        "endpoint": S3_ENDPOINT_URL or None,
        "prefix": S3_PREFIX or None,
        "local_dir": None if backend() == "s3" else str(LOCAL_DIR),
    }
