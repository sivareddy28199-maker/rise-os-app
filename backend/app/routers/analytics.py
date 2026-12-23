from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.security import get_current_user
from app.services.analytics import build_analytics_report

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("")
def get_analytics(
    range_key: str = Query(default="weekly", alias="range"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if range_key not in {"daily", "weekly", "monthly"}:
        range_key = "weekly"
    return build_analytics_report(db, user, range_key)
