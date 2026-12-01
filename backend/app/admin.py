"""Owner-only admin API. Admins are the verified accounts listed in ADMIN_EMAILS."""
import logging
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.auth import is_admin, require_admin
from app.database import get_db
from app.models import AIUsage, InterviewHistory, RefreshToken, User

router = APIRouter(prefix="/admin", tags=["Admin"])
logger = logging.getLogger(__name__)

CHART_DAYS = 14


def _utc_date(value):
    if value.tzinfo is not None:
        value = value.astimezone(timezone.utc)
    return value.date()


def _day_series(values, today):
    """[{date, count}] for the last CHART_DAYS days (days with nothing = 0)."""
    counts = Counter(_utc_date(v) for v in values if v is not None)
    series = []
    for offset in range(CHART_DAYS - 1, -1, -1):
        day = today - timedelta(days=offset)
        series.append({"date": day.isoformat(), "count": counts.get(day, 0)})
    return series


def _usage_by_feature(db: Session, since):
    rows = (
        db.query(AIUsage.feature, func.count(AIUsage.id))
        .filter(AIUsage.created_at >= since)
        .group_by(AIUsage.feature)
        .all()
    )
    return {feature: count for feature, count in rows}


@router.get("/stats")
def stats(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    now = datetime.now(timezone.utc)
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    chart_start = day_start - timedelta(days=CHART_DAYS - 1)

    def count(query):
        return query.scalar() or 0

    users = {
        "total": count(db.query(func.count(User.id))),
        "verified": count(db.query(func.count(User.id)).filter(User.is_email_verified.is_(True))),
        "active": count(db.query(func.count(User.id)).filter(User.is_active.is_(True))),
        "new_today": count(db.query(func.count(User.id)).filter(User.created_at >= day_start)),
        "new_7d": count(db.query(func.count(User.id)).filter(User.created_at >= now - timedelta(days=7))),
    }

    average = db.query(func.avg(InterviewHistory.percentage)).filter(
        InterviewHistory.status == "completed"
    ).scalar()
    interviews = {
        "total": count(db.query(func.count(InterviewHistory.id))),
        "completed": count(
            db.query(func.count(InterviewHistory.id)).filter(InterviewHistory.status == "completed")
        ),
        "average_score": round(float(average), 1) if average is not None else None,
    }
    interviews["in_progress"] = interviews["total"] - interviews["completed"]

    signups = [
        row[0]
        for row in db.query(User.created_at).filter(User.created_at >= chart_start).all()
    ]
    completed_dates = [
        row[0]
        for row in db.query(InterviewHistory.completed_at)
        .filter(InterviewHistory.completed_at >= chart_start)
        .all()
    ]

    role_key = func.lower(func.trim(InterviewHistory.role))  # "Data Analyst" and "data analyst " are one role
    top_roles = (
        db.query(func.min(func.trim(InterviewHistory.role)), func.count(InterviewHistory.id).label("n"))
        .group_by(role_key)
        .order_by(func.count(InterviewHistory.id).desc(), role_key)
        .limit(8)
        .all()
    )

    today = day_start.date()
    return {
        "users": users,
        "interviews": interviews,
        "ai_usage": {
            "last_24h": _usage_by_feature(db, now - timedelta(hours=24)),
            "last_7d": _usage_by_feature(db, now - timedelta(days=7)),
        },
        "signups_by_day": _day_series(signups, today),
        "interviews_by_day": _day_series(completed_dates, today),
        "top_roles": [{"role": role, "count": n} for role, n in top_roles],
    }


@router.get("/users")
def list_users(
    q: str = Query("", max_length=100),
    limit: int = Query(25, ge=1, le=100),
    offset: int = Query(0, ge=0),
    status: Literal["all", "active", "disabled", "unverified"] = Query("all"),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    query = db.query(User)

    # same meaning as the badge in the dashboard: disabled wins, then unverified, then active
    if status == "disabled":
        query = query.filter(User.is_active.is_(False))
    elif status == "unverified":
        query = query.filter(User.is_active.is_(True), User.is_email_verified.is_(False))
    elif status == "active":
        query = query.filter(User.is_active.is_(True), User.is_email_verified.is_(True))

    term = q.strip()
    if term:
        escaped = term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = f"%{escaped}%"
        query = query.filter(
            or_(User.email.ilike(pattern, escape="\\"), User.name.ilike(pattern, escape="\\"))
        )

    total = query.count()
    page = query.order_by(User.id.desc()).offset(offset).limit(limit).all()
    ids = [u.id for u in page]

    interview_counts = dict(
        db.query(InterviewHistory.user_id, func.count(InterviewHistory.id))
        .filter(InterviewHistory.user_id.in_(ids))
        .group_by(InterviewHistory.user_id)
        .all()
    )
    since = datetime.now(timezone.utc) - timedelta(hours=24)
    ai_counts = dict(
        db.query(AIUsage.user_id, func.count(AIUsage.id))
        .filter(AIUsage.user_id.in_(ids), AIUsage.created_at >= since)
        .group_by(AIUsage.user_id)
        .all()
    )

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "users": [
            {
                "id": u.id,
                "name": u.name,
                "email": u.email,
                "is_active": u.is_active,
                "is_email_verified": u.is_email_verified,
                "is_admin": is_admin(u),
                "created_at": u.created_at.isoformat() if u.created_at else None,
                "interviews": interview_counts.get(u.id, 0),
                "ai_uses_24h": ai_counts.get(u.id, 0),
            }
            for u in page
        ],
    }


class UserStatusRequest(BaseModel):
    is_active: bool


@router.post("/users/{user_id}/status")
def set_user_status(
    user_id: int,
    data: UserStatusRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(404, "User not found.")
    if target.id == admin.id:
        raise HTTPException(400, "You cannot change your own account from here.")
    if is_admin(target):
        raise HTTPException(400, "Admin accounts cannot be disabled from here.")

    if target.is_active == data.is_active:
        return {"id": target.id, "is_active": target.is_active}  # nothing to change

    target.is_active = data.is_active
    if not data.is_active:
        target.token_version += 1  # active logins stop working immediately
        db.query(RefreshToken).filter(
            RefreshToken.user_id == target.id,
            RefreshToken.revoked_at.is_(None),
        ).update({"revoked_at": datetime.now(timezone.utc)})
    db.commit()

    logger.info("Admin %s set user %s is_active=%s", admin.id, target.id, data.is_active)
    return {"id": target.id, "is_active": target.is_active}
