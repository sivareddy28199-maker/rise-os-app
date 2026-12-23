from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

DEFAULT_TIMEZONE = "Asia/Kolkata"


def safe_zoneinfo(tz_name: str | None) -> ZoneInfo:
    if not tz_name:
        return ZoneInfo(DEFAULT_TIMEZONE)
    try:
        return ZoneInfo(tz_name.strip())
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo(DEFAULT_TIMEZONE)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def utc_now_iso() -> str:
    return utc_now().isoformat().replace("+00:00", "Z")


def user_today(tz_name: str | None = DEFAULT_TIMEZONE, now_utc: datetime | None = None) -> str:
    ref = now_utc or utc_now()
    if ref.tzinfo is None:
        ref = ref.replace(tzinfo=timezone.utc)
    return ref.astimezone(safe_zoneinfo(tz_name)).date().isoformat()


def parse_date(date_str: str) -> date:
    return date.fromisoformat(date_str)


def add_days(date_str: str, days: int) -> str:
    return (parse_date(date_str) + timedelta(days=days)).isoformat()


def week_start_monday(date_str: str) -> str:
    d = parse_date(date_str)
    return (d - timedelta(days=d.weekday())).isoformat()


def month_bounds(month_str: str) -> tuple[str, str]:
    """Given 'YYYY-MM', return (first_day, last_day) ISO dates."""
    year, month = (int(p) for p in month_str.split("-"))
    first = date(year, month, 1)
    if month == 12:
        nxt = date(year + 1, 1, 1)
    else:
        nxt = date(year, month + 1, 1)
    return first.isoformat(), (nxt - timedelta(days=1)).isoformat()


def iso_weekday_zero_mon(date_str: str) -> int:
    """0 = Monday .. 6 = Sunday."""
    return parse_date(date_str).weekday()
