
import os
import secrets
import hashlib
import hmac
import logging
import smtplib
import time

from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from pathlib import Path

import jwt
from dotenv import load_dotenv
from pwdlib import PasswordHash
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, EmailOTP, PasswordReset, RefreshToken

load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=False)

router = APIRouter(prefix="/auth", tags=["Authentication"])

password_hash = PasswordHash.recommended()
# Used so a login for an unknown email takes as long as a real one (no timing leak).
_DUMMY_HASH = password_hash.hash("prepmate-timing-protection")
security = HTTPBearer()

JWT_SECRET = os.getenv("JWT_SECRET")
if not JWT_SECRET:
    raise RuntimeError("JWT_SECRET is missing from backend .env")

logger = logging.getLogger(__name__)

if len(JWT_SECRET) < 32:
    raise RuntimeError(
        "JWT_SECRET is too short. Use at least 32 random characters."
    )

JWT_ALGORITHM = "HS256"
TOKEN_EXPIRE_MINUTES = 15
REFRESH_EXPIRE_DAYS = 30
REFRESH_COOKIE = "prepmate_refresh"
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() in {"1", "true", "yes"}
COOKIE_SAMESITE = os.getenv("COOKIE_SAMESITE", "lax").lower()
OTP_EXPIRE_MINUTES = 5
OTP_RESEND_SECONDS = 60
OTP_MAX_ATTEMPTS = 5


if COOKIE_SAMESITE not in {"lax", "strict", "none"}:
    raise RuntimeError("COOKIE_SAMESITE must be lax, strict or none.")
if COOKIE_SAMESITE == "none" and not COOKIE_SECURE:
    raise RuntimeError("COOKIE_SAMESITE=none requires COOKIE_SECURE=true (HTTPS).")


_COMMON_PASSWORDS = {
    "password", "password1", "password12", "password123", "passw0rd", "12345678", "123456789",
    "1234567890", "12341234", "11111111", "00000000", "qwerty123", "qwertyui", "qwertyuiop",
    "iloveyou", "abc12345", "abcd1234", "admin123", "letmein1", "welcome1", "welcome123",
    "pakistan", "pakistan1", "pakistan123", "prepmate", "prepmate123", "prepmateai",
}


def check_password_strength(value: str) -> str:
    """Rejects the passwords attackers try first. Raises ValueError with a friendly message."""
    lowered = value.lower()
    if lowered in _COMMON_PASSWORDS:
        raise ValueError("This password is too common. Please choose a less guessable one.")
    if len(set(value)) < 3:
        raise ValueError("This password is too simple. Mix different letters, numbers or symbols.")
    if value.strip() != value:
        raise ValueError("Password cannot start or end with a space.")
    return value


# ---- Per-account brute-force protection (in memory, on top of the per-IP limit) ----
LOGIN_MAX_FAILS = int(os.getenv("LOGIN_MAX_FAILS", "8"))
LOGIN_LOCK_SECONDS = int(os.getenv("LOGIN_LOCK_SECONDS", "900"))
_failed_logins: dict[str, deque] = defaultdict(deque)


def _login_locked(email: str) -> bool:
    window = _failed_logins.get(email)
    if not window:
        return False
    now = time.monotonic()
    while window and now - window[0] > LOGIN_LOCK_SECONDS:
        window.popleft()
    if not window:
        _failed_logins.pop(email, None)
        return False
    return len(window) >= LOGIN_MAX_FAILS


def _record_failed_login(email: str):
    if len(_failed_logins) > 10000:  # keep memory bounded
        _failed_logins.clear()
    _failed_logins[email].append(time.monotonic())


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def _strong_password(cls, value):
        return check_password_strength(value)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class OTPRequest(BaseModel):
    email: EmailStr


class VerifyOTPRequest(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^[0-9]{6}$")

class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^[0-9]{6}$")
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def _strong_password(cls, value):
        return check_password_strength(value)


def create_access_token(user: User):
    expires = datetime.now(timezone.utc) + timedelta(
        minutes=TOKEN_EXPIRE_MINUTES
    )
    payload = {
        "sub": str(user.id),
        "ver": user.token_version,
        "exp": expires,
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def otp_digest(code: str, purpose: str = ""):
    """purpose="" keeps the email-verification hash; "reset" is separate."""
    prefix = f"{purpose}:" if purpose else ""
    return hashlib.sha256(
        f"{JWT_SECRET}:{prefix}{code}".encode()
    ).hexdigest()

def send_email(to: str, subject: str, body: str):
    """Send a plain-text email through any SMTP provider."""
    smtp_email = os.getenv("SMTP_EMAIL")
    smtp_password = os.getenv("SMTP_PASSWORD")
    smtp_user = os.getenv("SMTP_USER") or smtp_email
    smtp_from = os.getenv("SMTP_FROM") or smtp_email
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))

    if not smtp_user or not smtp_password or not smtp_from:
        raise RuntimeError("SMTP_EMAIL or SMTP_PASSWORD is missing.")

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = smtp_from
    message["To"] = to
    message.set_content(body)

    if smtp_port == 465:
        with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15) as server:
            server.login(smtp_user, smtp_password)
            server.send_message(message)
    else:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
            server.starttls()
            server.login(smtp_user, smtp_password)
            server.send_message(message)


def send_otp_email(email: str, code: str):
    send_email(
        email,
        "PrepMate AI - Email Verification Code",
        f"""Hello,

Your PrepMate AI verification code is: {code}

This code expires in 5 minutes.

If you did not request this code, please ignore this email.

PrepMate AI Team""",
    )


def send_reset_email(email: str, code: str):
    try:
        send_email(
            email,
            "PrepMate AI - Password Reset Code",
            f"""Hello,

Your PrepMate AI password reset code is: {code}

This code expires in {OTP_EXPIRE_MINUTES} minutes.

If you did not ask to reset your password, please ignore this email.
Your password will not change unless this code is used.

PrepMate AI Team""",
        )
    except Exception:
        logger.exception("Could not send password reset email")

def issue_otp(user: User, db: Session):
    now = datetime.now(timezone.utc)

    previous = (
        db.query(EmailOTP)
        .filter(EmailOTP.user_id == user.id)
        .order_by(EmailOTP.id.desc())
        .first()
    )

    if previous:
        last_sent = previous.last_sent_at
        if last_sent.tzinfo is None:
            last_sent = last_sent.replace(tzinfo=timezone.utc)

        if (now - last_sent).total_seconds() < OTP_RESEND_SECONDS:
            raise HTTPException(
                429, "Please wait 60 seconds before requesting another OTP."
            )

    code = f"{secrets.randbelow(900000) + 100000}"

    db.query(EmailOTP).filter(
        EmailOTP.user_id == user.id
    ).delete()

    otp_record = EmailOTP(
        user_id=user.id,
        otp_hash=otp_digest(code),
        expires_at=now + timedelta(minutes=OTP_EXPIRE_MINUTES),
        attempts=0,
        last_sent_at=now
    )

    db.add(otp_record)
    db.commit()

    try:
        send_otp_email(user.email, code)
    except Exception:
        db.delete(otp_record)
        db.commit()
        raise HTTPException(
            503, "Unable to send verification email. Please try again."
        )


def admin_emails() -> set:
    """Owner accounts. Set ADMIN_EMAILS=you@example.com (comma separated) in backend/.env."""
    return {
        e.strip().lower()
        for e in os.getenv("ADMIN_EMAILS", "").split(",")
        if e.strip()
    }


def is_admin(user: User) -> bool:
    return user.email.lower() in admin_emails()


def public_user(user: User) -> dict:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "is_admin": is_admin(user),
    }


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    try:
        payload = jwt.decode(
            credentials.credentials,
            JWT_SECRET,
            algorithms=[JWT_ALGORITHM]
        )
        user_id = int(payload.get("sub"))
        token_version = int(payload.get("ver", -1))
    except (jwt.InvalidTokenError, TypeError, ValueError):
        raise HTTPException(401, "Invalid or expired access token.")

    user = db.query(User).filter(User.id == user_id).first()

    if not user or not user.is_active:
        raise HTTPException(401, "User account is unavailable.")

    if not user.is_email_verified:
        raise HTTPException(403, "Please verify your email first.")

    if token_version != user.token_version:
        raise HTTPException(401, "Your session has expired. Please login again.")

    return user


def require_admin(user: User = Depends(get_current_user)):
    """Only verified accounts whose email is listed in ADMIN_EMAILS get through."""
    if not is_admin(user):
        raise HTTPException(403, "Admin access required.")
    return user


def auth_response(user: User):
    return {
        "access_token": create_access_token(user),
        "token_type": "bearer",
        "user": public_user(user),
    }


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _issue_refresh(user: User, db: Session, response: Response):
    raw = secrets.token_urlsafe(48)
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=_hash_token(raw),
            expires_at=datetime.now(timezone.utc) + timedelta(days=REFRESH_EXPIRE_DAYS),
        )
    )
    db.commit()
    response.set_cookie(
        REFRESH_COOKIE,
        raw,
        max_age=REFRESH_EXPIRE_DAYS * 86400,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite=COOKIE_SAMESITE,
        path="/api/auth",
    )


@router.post("/register")
def register(data: RegisterRequest, db: Session = Depends(get_db)):
    email = data.email.lower().strip()

    existing = db.query(User).filter(User.email == email).first()

    if existing:
        if not existing.is_email_verified:
            # The person signing up again is the real owner of this inbox (they will have
            # to type the emailed code), so THEIR name and password replace the old ones.
            # Without this, whoever registered an email first could choose the password.
            # Not committed here: issue_otp commits only when a new code is really sent, so a
            # request that is refused (60 s wait) cannot change anyone's password.
            existing.name = data.name.strip()
            existing.password_hash = password_hash.hash(data.password)
            issue_otp(existing, db)
            return {
                "message": "Verification code sent to your email.",
                "email": email
            }

        raise HTTPException(
            409, "An account with this email already exists."
        )

    user = User(
        name=data.name.strip(),
        email=email,
        password_hash=password_hash.hash(data.password),
        is_email_verified=False
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    issue_otp(user, db)

    return {
        "message": "Verification code sent to your email.",
        "email": email
    }


@router.post("/verify-otp")
def verify_otp(data: VerifyOTPRequest, db: Session = Depends(get_db)):
    email = data.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()

    if not user:
        raise HTTPException(404, "Account not found.")

    if user.is_email_verified:
        return {
            "message": "Email is already verified. Please login.",
            "verified": True
        }

    record = (
        db.query(EmailOTP)
        .filter(EmailOTP.user_id == user.id)
        .order_by(EmailOTP.id.desc())
        .first()
    )

    if not record:
        raise HTTPException(400, "OTP not found. Please request a new one.")

    now = datetime.now(timezone.utc)
    expiry = record.expires_at

    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)

    if now > expiry:
        db.delete(record)
        db.commit()
        raise HTTPException(400, "OTP has expired. Please request a new one.")

    if record.attempts >= OTP_MAX_ATTEMPTS:
        db.delete(record)
        db.commit()
        raise HTTPException(429, "Too many attempts. Request a new OTP.")

    if not hmac.compare_digest(record.otp_hash, otp_digest(data.code)):
        record.attempts += 1
        db.commit()
        raise HTTPException(400, "Incorrect verification code.")

    user.is_email_verified = True
    db.delete(record)
    db.commit()
    db.refresh(user)

    return {
    "message": "Email verified successfully. Please login to continue.",
    "verified": True
}

@router.post("/resend-otp")
def resend_otp(data: OTPRequest, db: Session = Depends(get_db)):
    email = data.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()

    if not user:
        raise HTTPException(404, "Account not found.")

    if user.is_email_verified:
        raise HTTPException(400, "Email is already verified.")

    issue_otp(user, db)

    return {"message": "A new verification code has been sent."}

FORGOT_MESSAGE = (
    "If an account exists for this email, a password reset code has been sent."
)


def _aware(value):
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


@router.post("/forgot-password")
def forgot_password(
    data: ForgotPasswordRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """Always answers the same way, so nobody can discover which emails are registered."""
    email = data.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()

    if user and user.is_active and user.is_email_verified:
        now = datetime.now(timezone.utc)
        previous = (
            db.query(PasswordReset)
            .filter(PasswordReset.user_id == user.id)
            .order_by(PasswordReset.id.desc())
            .first()
        )
        too_soon = (
            previous is not None
            and (now - _aware(previous.last_sent_at)).total_seconds() < OTP_RESEND_SECONDS
        )

        if not too_soon:
            code = f"{secrets.randbelow(900000) + 100000}"
            db.query(PasswordReset).filter(PasswordReset.user_id == user.id).delete()
            db.add(
                PasswordReset(
                    user_id=user.id,
                    otp_hash=otp_digest(code, "reset"),
                    expires_at=now + timedelta(minutes=OTP_EXPIRE_MINUTES),
                    attempts=0,
                    last_sent_at=now,
                )
            )
            db.commit()
            background.add_task(send_reset_email, user.email, code)

    return {"message": FORGOT_MESSAGE}


@router.post("/reset-password")
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    invalid = HTTPException(400, "Invalid or expired code. Please request a new one.")

    email = data.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()
    if not user or not user.is_active:
        raise invalid

    record = (
        db.query(PasswordReset)
        .filter(PasswordReset.user_id == user.id)
        .order_by(PasswordReset.id.desc())
        .first()
    )
    if not record:
        raise invalid

    now = datetime.now(timezone.utc)
    if now > _aware(record.expires_at) or record.attempts >= OTP_MAX_ATTEMPTS:
        db.delete(record)
        db.commit()
        raise invalid

    if not hmac.compare_digest(record.otp_hash, otp_digest(data.code, "reset")):
        record.attempts += 1
        db.commit()
        raise invalid

    user.password_hash = password_hash.hash(data.new_password)
    user.token_version += 1  # every existing login stops working
    db.delete(record)
    db.query(RefreshToken).filter(
        RefreshToken.user_id == user.id,
        RefreshToken.revoked_at.is_(None),
    ).update({"revoked_at": now})
    db.commit()

    return {"message": "Password updated successfully. Please login with your new password."}

@router.post("/login")
def login(data: LoginRequest, response: Response, db: Session = Depends(get_db)):
    email = data.email.lower().strip()

    if _login_locked(email):
        raise HTTPException(
            429,
            "Too many failed login attempts. Please wait 15 minutes or use 'Forgot password'.",
        )

    user = db.query(User).filter(User.email == email).first()
    password_ok = password_hash.verify(
        data.password, user.password_hash if user else _DUMMY_HASH
    )

    if not user or not password_ok:
        _record_failed_login(email)
        raise HTTPException(401, "Incorrect email or password.")

    _failed_logins.pop(email, None)

    if not user.is_active:
        raise HTTPException(403, "Your account is disabled.")

    if not user.is_email_verified:
        raise HTTPException(403, "Please verify your email before logging in.")

    _issue_refresh(user, db, response)
    return auth_response(user)

@router.get("/me")
def get_profile(user: User = Depends(get_current_user)):
    return public_user(user)

@router.post("/refresh")
def refresh(request: Request, response: Response, db: Session = Depends(get_db)):
    raw = request.cookies.get(REFRESH_COOKIE)
    if not raw:
        raise HTTPException(401, "Session expired. Please login again.")

    record = (
        db.query(RefreshToken)
        .filter(RefreshToken.token_hash == _hash_token(raw))
        .first()
    )
    if not record:
        raise HTTPException(401, "Session expired. Please login again.")

    now = datetime.now(timezone.utc)

    if record.revoked_at is not None:
        revoked = record.revoked_at
        if revoked.tzinfo is None:
            revoked = revoked.replace(tzinfo=timezone.utc)
        # An old token was reused after the 10 s grace period = suspected theft: revoke all sessions
        if (now - revoked).total_seconds() > 10:
            db.query(RefreshToken).filter(
                RefreshToken.user_id == record.user_id,
                RefreshToken.revoked_at.is_(None),
            ).update({"revoked_at": now})
            db.commit()
        raise HTTPException(401, "Session expired. Please login again.")

    expires = record.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if now > expires:
        raise HTTPException(401, "Session expired. Please login again.")

    user = db.query(User).filter(User.id == record.user_id).first()
    record.revoked_at = now  # rotation: the old token is revoked

    if not user or not user.is_active or not user.is_email_verified:
        db.commit()
        raise HTTPException(401, "User account is unavailable.")

    _issue_refresh(user, db, response)  # new token (the commit happens here)
    return auth_response(user)


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    raw = request.cookies.get(REFRESH_COOKIE)
    if raw:
        record = (
            db.query(RefreshToken)
            .filter(RefreshToken.token_hash == _hash_token(raw))
            .first()
        )
        if record and record.revoked_at is None:
            # Only THIS device is logged out. (Other devices keep working; use
            # "Change password" to sign out everywhere.)
            record.revoked_at = datetime.now(timezone.utc)
            db.commit()

    response.delete_cookie(REFRESH_COOKIE, path="/api/auth")
    return {"message": "Logged out successfully."}