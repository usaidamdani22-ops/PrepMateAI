import logging
import os
import time
from datetime import datetime, timedelta, timezone
from collections import defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import or_, text

from app import models  # noqa: F401 - registers SQLAlchemy models
from app.database import Base, SessionLocal, engine
from app.models import EmailOTP, PasswordReset, RefreshToken
from app.interview import router as interview_router
from app.resume import router as resume_router
from app.job_match import router as job_match_router
from app.roadmap import router as roadmap_router
from app.auth import router as auth_router
from app.account import router as account_router
from app.admin import router as admin_router

logger = logging.getLogger("prepmate")


def _upgrade_history_table():
    """Safely upgrade an older database table to the current schema."""
    steps = [
        "ALTER TABLE interview_history ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'in_progress'",
        "ALTER TABLE interview_history ADD COLUMN IF NOT EXISTS questions JSON",
        "ALTER TABLE interview_history ADD COLUMN IF NOT EXISTS answers JSON",
        "ALTER TABLE interview_history ADD COLUMN IF NOT EXISTS current_question INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE interview_history ADD COLUMN IF NOT EXISTS total_questions INTEGER NOT NULL DEFAULT 10",
        "ALTER TABLE interview_history ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now()",
        "ALTER TABLE interview_history ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ",
        "CREATE INDEX IF NOT EXISTS ix_ai_usage_user_feature_created ON ai_usage (user_id, feature, created_at)",
        "UPDATE interview_history SET status='completed', completed_at=COALESCE(completed_at, created_at) WHERE status='in_progress' AND evaluations IS NOT NULL AND total_score IS NOT NULL",
    ]
    for sql in steps:
        try:
            with engine.begin() as conn:
                conn.execute(text(sql))
        except Exception as exc:  # e.g. column already exists / SQLite in tests
            logger.info("Schema step skipped (%s): %s", type(exc).__name__, sql[:60])


def _cleanup_expired():
    """Removes dead one-time codes and old revoked sessions so tables do not grow forever."""
    now = datetime.now(timezone.utc)
    try:
        with SessionLocal() as db:
            db.query(EmailOTP).filter(EmailOTP.expires_at < now - timedelta(days=1)).delete(synchronize_session=False)
            db.query(PasswordReset).filter(PasswordReset.expires_at < now - timedelta(days=1)).delete(synchronize_session=False)
            db.query(RefreshToken).filter(
                or_(
                    RefreshToken.expires_at < now,
                    RefreshToken.revoked_at < now - timedelta(days=7),
                )
            ).delete(synchronize_session=False)
            db.commit()
    except Exception:
        logger.exception("Cleanup of expired records failed")


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    _upgrade_history_table()
    _cleanup_expired()
    yield


DISABLE_DOCS = os.getenv("DISABLE_DOCS", "").lower() in {"1", "true", "yes"}

app = FastAPI(
    title="PrepMate AI",
    description="AI Powered Career Preparation Platform",
    version="2.0.0",
    lifespan=lifespan,
    docs_url=None if DISABLE_DOCS else "/docs",
    redoc_url=None if DISABLE_DOCS else "/redoc",
    openapi_url=None if DISABLE_DOCS else "/openapi.json",
)

# ---- CORS: set ALLOWED_ORIGINS="https://yourdomain.com,https://www.yourdomain.com" when live ----
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if o.strip()
]

# ---- Per-IP rate limits (protect your AI quota and stop password guessing) ----
# RATE_LIMIT_PER_MIN       : all POST /api requests (default 30 / minute)
# AUTH_RATE_LIMIT_PER_MIN  : login, register, OTP and password-reset (default 10 / minute)
# TRUST_PROXY=true         : set ONLY when the app runs behind a reverse proxy / host such as
#                            Render, Railway, Nginx or Cloudflare, so the real client IP is used.
RATE_LIMIT = int(os.getenv("RATE_LIMIT_PER_MIN", "30"))
AUTH_RATE_LIMIT = int(os.getenv("AUTH_RATE_LIMIT_PER_MIN", "20"))  # mobile networks share IPs, so not too low
MAX_BODY_BYTES = int(os.getenv("MAX_BODY_MB", "8")) * 1024 * 1024
HSTS_ENABLED = os.getenv("COOKIE_SECURE", "").lower() in {"1", "true", "yes"}
TRUST_PROXY = os.getenv("TRUST_PROXY", "").lower() in {"1", "true", "yes"}
_STRICT_AUTH_PATHS = {
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/verify-otp",
    "/api/auth/resend-otp",
    "/api/auth/forgot-password",
    "/api/auth/reset-password",
    "/api/account/change-password",
    "/api/account/delete",
}
_hits: dict[str, deque] = defaultdict(deque)


def _client_ip(request: Request) -> str:
    if TRUST_PROXY:
        forwarded = request.headers.get("x-forwarded-for", "")
        # The LAST entry is the one added by our own proxy. The first entries can be
        # written by the client, so using them would let anyone fake their IP.
        if forwarded:
            return forwarded.split(",")[-1].strip() or "unknown"
    return request.client.host if request.client else "unknown"


def _too_many(key: str, limit: int, now: float) -> bool:
    window = _hits[key]
    while window and now - window[0] > 60:
        window.popleft()
    if len(window) >= limit:
        return True
    window.append(now)
    return False


@app.middleware("http")
async def rate_limit_and_headers(request: Request, call_next):
    if request.method == "POST" and request.url.path.startswith("/api"):
        ip = _client_ip(request)
        now = time.monotonic()

        limited = _too_many(f"all:{ip}", RATE_LIMIT, now)
        if not limited and request.url.path in _STRICT_AUTH_PATHS:
            limited = _too_many(f"auth:{ip}", AUTH_RATE_LIMIT, now)

        if limited:
            return JSONResponse(
                {"detail": "Too many requests. Please wait a minute and try again."},
                status_code=429,
                headers={"Retry-After": "60"},
            )

        if len(_hits) > 5000:  # keep memory bounded
            for key in [k for k, v in _hits.items() if not v or now - v[-1] > 60]:
                _hits.pop(key, None)

    # Refuse huge uploads early (resumes are limited to 5 MB).
    try:
        declared = int(request.headers.get("content-length") or 0)
    except ValueError:
        declared = 0
    if declared > MAX_BODY_BYTES:
        return JSONResponse({"detail": "The upload is too large."}, status_code=413)

    try:
        response = await call_next(request)
    except Exception:
        # Answered here (inside CORS) so the browser shows a real message, not a CORS error.
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        response = JSONResponse(
            {"detail": "Something went wrong on our side. Please try again."},
            status_code=500,
        )

    if request.url.path.startswith("/api"):
        response.headers.setdefault("Cache-Control", "no-store")
    if HSTS_ENABLED:
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(resume_router, prefix="/api")
app.include_router(interview_router, prefix="/api/interview")
app.include_router(job_match_router, prefix="/api")
app.include_router(roadmap_router, prefix="/api")
app.include_router(auth_router, prefix="/api")
app.include_router(account_router, prefix="/api")
app.include_router(admin_router, prefix="/api")

@app.get("/")
def home():
    return {"message": "Welcome to PrepMate AI!", "status": "Backend is running"}


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "application": "PrepMate AI",
        "backend": "FastAPI",
        "version": "2.0.0",
    }


@app.get("/api/info")
def get_info():
    return {
        "name": "PrepMate AI",
        "description": "Personal AI Career Coach",
        "features": [
            "AI Mock Interview",
            "Resume Analyzer",
            "Job Matching",
            "Learning Roadmap",
        ],
    }


@app.get("/ready")
def readiness_check():
    """Use this as the host's health check if you want the database tested too."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "ready"}
    except Exception:
        logger.exception("Readiness check failed")
        return JSONResponse({"status": "database_unavailable"}, status_code=503)
