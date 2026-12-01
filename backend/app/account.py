"""Things a logged-in user can do with their own account."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.auth import (
    REFRESH_COOKIE,
    _issue_refresh,
    auth_response,
    check_password_strength,
    get_current_user,
    password_hash,
)
from app.database import get_db
from app.models import (
    AIUsage,
    EmailOTP,
    InterviewHistory,
    PasswordReset,
    RefreshToken,
    User,
)
from app.quota import usage_summary

router = APIRouter(prefix="/account", tags=["Account"])


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def _strong_password(cls, value):
        return check_password_strength(value)


class DeleteAccountRequest(BaseModel):
    password: str = Field(min_length=1, max_length=128)


@router.get("/usage")
def my_usage(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Today's AI allowance (rolling 24 hours)."""
    return {"usage": usage_summary(db, current_user)}


# NOTE: a wrong password answers 400, never 401. The frontend treats a 401 as
# "session expired" and would log the person out for a simple typing mistake.
@router.post("/change-password")
def change_password(
    data: ChangePasswordRequest,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not password_hash.verify(data.current_password, current_user.password_hash):
        raise HTTPException(400, "Your current password is incorrect.")

    if data.current_password == data.new_password:
        raise HTTPException(400, "Your new password must be different from the current one.")

    current_user.password_hash = password_hash.hash(data.new_password)
    current_user.token_version += 1  # every other device is logged out
    db.query(RefreshToken).filter(
        RefreshToken.user_id == current_user.id,
        RefreshToken.revoked_at.is_(None),
    ).update({"revoked_at": datetime.now(timezone.utc)})
    db.commit()

    _issue_refresh(current_user, db, response)  # this device stays logged in
    return {
        **auth_response(current_user),
        "message": "Password changed. Your other devices have been logged out.",
    }


@router.post("/delete")
def delete_account(
    data: DeleteAccountRequest,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Permanently deletes the account and everything stored about it."""
    if not password_hash.verify(data.password, current_user.password_hash):
        raise HTTPException(400, "Password is incorrect.")

    user_id = current_user.id
    try:
        # Deleted explicitly (not only via database cascade) so nothing is left behind.
        for model in (InterviewHistory, EmailOTP, PasswordReset, AIUsage, RefreshToken):
            db.query(model).filter(model.user_id == user_id).delete(synchronize_session=False)
        db.query(User).filter(User.id == user_id).delete(synchronize_session=False)
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(500, "Could not delete your account. Please try again.")

    response.delete_cookie(REFRESH_COOKIE, path="/api/auth")
    return {"message": "Your account and all of its data have been deleted."}
