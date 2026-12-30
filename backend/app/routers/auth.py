from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.models import User, UserTarget
from app.schemas import (
    ChangePasswordRequest,
    DeleteAccountRequest,
    LoginRequest,
    RegisterRequest,
    TargetsOut,
    UserOut,
)
from app.security import (
    clear_session_cookie,
    client_ip,
    create_access_token,
    decode_access_token_claims,
    get_current_user,
    hash_password,
    hash_rate_key,
    rate_limiter,
    set_session_cookie,
    verify_password,
)
from app.services.timezone import DEFAULT_TIMEZONE, safe_zoneinfo

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if not parts:
        return "RO"
    if len(parts) == 1:
        return parts[0][:2].upper()
    return (parts[0][0] + parts[-1][0]).upper()


def _user_payload(user: User) -> dict:
    return {
        "user": UserOut.model_validate(user).model_dump(),
        "targets": TargetsOut.model_validate(user.targets).model_dump() if user.targets else None,
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    rate_limiter.check(f"auth:{client_ip(request)}", settings.rate_limit_auth_per_min)
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    tz_name = str(safe_zoneinfo(payload.timezone)) if payload.timezone else DEFAULT_TIMEZONE
    user = User(
        name=payload.name.strip(),
        email=payload.email,
        password_hash=hash_password(payload.password),
        avatar_initials=_initials(payload.name),
        timezone=tz_name,
        token_version=0,
    )
    user.targets = UserTarget()
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, settings, token_version=user.token_version)
    set_session_cookie(response, token, settings)
    return {**_user_payload(user), "access_token": token}


@router.post("/login")
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    rate_limiter.check(f"auth:{client_ip(request)}", settings.rate_limit_auth_per_min)
    email = payload.email.strip().lower()
    rate_limiter.check(f"login-email:{hash_rate_key(email)}", limit=10, window_seconds=60)
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
        )

    if not user.targets:
        user.targets = UserTarget(user_id=user.id)
        db.commit()
        db.refresh(user)

    token = create_access_token(user.id, settings, token_version=int(user.token_version or 0))
    set_session_cookie(response, token, settings)
    return {**_user_payload(user), "access_token": token}


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    # Best-effort server-side revocation of the presented token (cookie or Bearer)
    token: str | None = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
    elif cookie_tok := request.cookies.get(settings.cookie_name):
        # Require CSRF header before revoking via cookie to avoid logout CSRF
        if request.headers.get(settings.csrf_header_name, "") == settings.csrf_header_value:
            token = cookie_tok
    if token:
        try:
            user_id, tv = decode_access_token_claims(token, settings)
            user = db.get(User, user_id)
            if user and int(user.token_version or 0) == tv:
                user.token_version = int(user.token_version or 0) + 1
                db.commit()
        except HTTPException:
            pass
    clear_session_cookie(response, settings)
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return _user_payload(user)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    response: Response,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    rate_limiter.check(f"pw-change:{user.id}", limit=10, window_seconds=60)
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")
    user.password_hash = hash_password(payload.new_password)
    user.token_version = int(user.token_version or 0) + 1
    db.commit()
    db.refresh(user)
    # Re-issue a fresh session token for the active device while revoking all old ones
    token = create_access_token(user.id, settings, token_version=user.token_version)
    set_session_cookie(response, token, settings)
    return {"ok": True, "message": "Password updated.", "access_token": token}


@router.delete("/account")
def delete_account(
    payload: DeleteAccountRequest,
    response: Response,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    rate_limiter.check(f"acct-del:{user.id}", limit=5, window_seconds=60)
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Password confirmation failed.")
    db.delete(user)
    db.commit()
    clear_session_cookie(response, settings)
    return {"ok": True, "message": "Account and all associated data permanently deleted."}
