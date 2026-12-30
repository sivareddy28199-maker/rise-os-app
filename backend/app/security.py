from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.models import User

JWT_ALGORITHM = "HS256"
SCRYPT_N = 16384
SCRYPT_R = 8
SCRYPT_P = 1


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=32
    )
    salt_b64 = base64.b64encode(salt).decode("ascii")
    hash_b64 = base64.b64encode(derived).decode("ascii")
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt_b64}${hash_b64}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, n_s, r_s, p_s, salt_b64, hash_b64 = stored.split("$", 5)
        if scheme != "scrypt":
            return False
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(hash_b64)
        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=int(n_s),
            r=int(r_s),
            p=int(p_s),
            dklen=len(expected),
        )
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def create_access_token(
    user_id: str, settings: Settings | None = None, *, token_version: int = 0
) -> str:
    cfg = settings or get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "tv": int(token_version),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=cfg.access_token_expire_minutes)).timestamp()),
    }
    return jwt.encode(payload, cfg.resolved_secret_key, algorithm=JWT_ALGORITHM)


def decode_access_token_claims(token: str, settings: Settings | None = None) -> tuple[str, int]:
    cfg = settings or get_settings()
    try:
        payload = jwt.decode(token, cfg.resolved_secret_key, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("sub")
        if not isinstance(user_id, str) or not user_id:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session token.")
        tv = payload.get("tv", 0)
        if not isinstance(tv, int) or isinstance(tv, bool) or tv < 0:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session token.")
        return user_id, tv
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired or invalid.") from exc


def decode_access_token(token: str, settings: Settings | None = None) -> str:
    user_id, _ = decode_access_token_claims(token, settings)
    return user_id


def set_session_cookie(response: Response, token: str, settings: Settings | None = None) -> None:
    cfg = settings or get_settings()
    response.set_cookie(
        key=cfg.cookie_name,
        value=token,
        httponly=True,
        samesite="lax",
        secure=cfg.cookie_secure,
        max_age=cfg.access_token_expire_minutes * 60,
        path="/",
    )


def clear_session_cookie(response: Response, settings: Settings | None = None) -> None:
    cfg = settings or get_settings()
    response.delete_cookie(key=cfg.cookie_name, path="/", samesite="lax", secure=cfg.cookie_secure)


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    token: str | None = None
    used_cookie = False

    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
    elif cookie_tok := request.cookies.get(settings.cookie_name):
        token = cookie_tok
        used_cookie = True

    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")

    # CSRF defense: state-changing cookie-authenticated requests must carry the custom header
    if used_cookie and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        csrf_val = request.headers.get(settings.csrf_header_name, "")
        if csrf_val != settings.csrf_header_value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Missing CSRF protection header.",
            )

    user_id, token_version = decode_access_token_claims(token, settings)
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account not found.")
    if int(getattr(user, "token_version", 0) or 0) != token_version:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session revoked. Please sign in again.",
        )
    return user


def hash_rate_key(value: str) -> str:
    return hashlib.sha256(value.strip().lower().encode("utf-8")).hexdigest()[:24]


class RateLimiter:
    """Thread-safe bounded in-memory sliding-window limiter for auth and AI routes."""

    def __init__(self, max_keys: int = 10000) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._max_keys = max_keys
        self._ops = 0

    def _prune(self, now: float, window_seconds: int) -> None:
        cutoff = now - max(window_seconds, 60)
        stale_keys = [k for k, q in self._hits.items() if not q or q[-1] < cutoff]
        for k in stale_keys:
            self._hits.pop(k, None)
        if len(self._hits) > self._max_keys:
            overflow = len(self._hits) - self._max_keys
            for k in list(self._hits.keys())[:overflow]:
                self._hits.pop(k, None)

    def check(self, key: str, limit: int, window_seconds: int = 60) -> None:
        now = time.monotonic()
        with self._lock:
            self._ops += 1
            if self._ops % 256 == 0 or len(self._hits) > self._max_keys:
                self._prune(now, window_seconds)
            bucket = self._hits[key]
            cutoff = now - window_seconds
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please wait a moment and try again.",
                )
            bucket.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()
            self._ops = 0


rate_limiter = RateLimiter()


def _is_trusted_proxy(ip_str: str, trusted: set[str]) -> bool:
    import ipaddress

    if ip_str in trusted:
        return True
    try:
        ip_obj = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    for entry in trusted:
        if "/" in entry:
            try:
                if ip_obj in ipaddress.ip_network(entry, strict=False):
                    return True
            except ValueError:
                continue
    return False


def client_ip(request: Request) -> str:
    peer_host = request.client.host if request.client else "unknown"
    trusted = get_settings().trusted_proxy_list
    if trusted and _is_trusted_proxy(peer_host, trusted):
        raw_forwarded = request.headers.get("X-Forwarded-For", "")
        if raw_forwarded:
            hops = [h.strip() for h in raw_forwarded.split(",") if h.strip()]
            # Walk right-to-left and pick the first untrusted client IP
            for hop in reversed(hops):
                if not _is_trusted_proxy(hop, trusted):
                    return hop
            if hops:
                return hops[0]
    return peer_host
