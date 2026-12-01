"""Per-user daily limits for AI features (protects your Gemini quota / bill).

Limits are rolling 24 hours. Change them from backend/.env:
    DAILY_LIMIT_INTERVIEW=5     DAILY_LIMIT_RESUME=5
    DAILY_LIMIT_JOB_MATCH=5     DAILY_LIMIT_ROADMAP=5
    QUOTA_EXEMPT_EMAILS=you@example.com   (no limit - for the owner / testing)

A slot is "refunded" automatically when the AI service itself fails (5xx),
so users are never charged for our errors.
"""
import os
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import AIUsage, User

DEFAULT_LIMITS = {"interview": 5, "resume": 5, "job_match": 5, "roadmap": 5}
LABELS = {
    "interview": "mock interviews",
    "resume": "resume analyses",
    "job_match": "job matches",
    "roadmap": "learning roadmaps",
}


def _limit(feature: str) -> int:
    raw = os.getenv(f"DAILY_LIMIT_{feature.upper()}")
    try:
        return max(0, int(raw)) if raw is not None else DEFAULT_LIMITS[feature]
    except ValueError:
        return DEFAULT_LIMITS[feature]


def _exempt(user: User) -> bool:
    emails = {e.strip().lower() for e in os.getenv("QUOTA_EXEMPT_EMAILS", "").split(",") if e.strip()}
    return user.email.lower() in emails


def reserve(db: Session, user: User, feature: str):
    """Take one slot or raise 429. Returns the usage id (or None if exempt)."""
    if _exempt(user):
        return None

    limit = _limit(feature)
    row = AIUsage(user_id=user.id, feature=feature)
    db.add(row)
    db.flush()

    since = datetime.now(timezone.utc) - timedelta(hours=24)
    used = (
        db.query(func.count(AIUsage.id))
        .filter(
            AIUsage.user_id == user.id,
            AIUsage.feature == feature,
            AIUsage.created_at >= since,
        )
        .scalar()
        or 0
    )
    if used > limit:
        db.rollback()
        raise HTTPException(
            429,
            f"You have reached today's limit of {limit} {LABELS.get(feature, feature)}. "
            "Please try again tomorrow.",
        )

    db.commit()
    return row.id


def refund(db: Session, usage_id):
    if usage_id is None:
        return
    try:
        db.rollback()
        db.query(AIUsage).filter(AIUsage.id == usage_id).delete()
        db.commit()
    except Exception:
        db.rollback()


@contextmanager
def ai_quota(db: Session, user: User, feature: str):
    """Use around the AI call:  with ai_quota(db, user, "roadmap"): ..."""
    usage_id = reserve(db, user, feature)
    try:
        yield
    except HTTPException as exc:
        if exc.status_code >= 500:  # our / provider failure -> give the slot back
            refund(db, usage_id)
        raise
    except Exception:
        refund(db, usage_id)
        raise

def usage_summary(db: Session, user: User) -> dict:
    """How much of today's allowance this user has used (shown on the Settings page)."""
    exempt = _exempt(user)
    since = datetime.now(timezone.utc) - timedelta(hours=24)
    rows = (
        db.query(AIUsage.feature, func.count(AIUsage.id))
        .filter(AIUsage.user_id == user.id, AIUsage.created_at >= since)
        .group_by(AIUsage.feature)
        .all()
    )
    used_by_feature = {feature: count for feature, count in rows}

    result = {}
    for feature in DEFAULT_LIMITS:
        limit = _limit(feature)
        used = used_by_feature.get(feature, 0)
        result[feature] = {
            "label": LABELS[feature],
            "limit": limit,
            "used": used,
            "remaining": max(0, limit - used),
            "unlimited": exempt,
        }
    return result
