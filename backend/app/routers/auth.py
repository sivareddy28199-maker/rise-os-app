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
    get_current_user,
    hash_password,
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
    )
    user.targets = UserTarget()
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, settings)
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

    token = create_access_token(user.id, settings)
    set_session_cookie(response, token, settings)
    return {**_user_payload(user), "access_token": token}


@router.post("/logout")
def logout(response: Response, settings: Settings = Depends(get_settings)):
    clear_session_cookie(response, settings)
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return _user_payload(user)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"ok": True, "message": "Password updated."}


@router.delete("/account")
def delete_account(
    payload: DeleteAccountRequest,
    response: Response,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Password confirmation failed.")
    db.delete(user)
    db.commit()
    clear_session_cookie(response, settings)
    return {"ok": True, "message": "Account and all associated data permanently deleted."}
