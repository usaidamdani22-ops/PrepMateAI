import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = BASE_DIR / ".env"
# override=False: real environment variables (set on Render/Railway/etc.) always win over a stray .env file.
load_dotenv(dotenv_path=ENV_PATH, override=False)

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError(f"DATABASE_URL is missing. Create backend .env at: {ENV_PATH}")

# Hosting providers often give "postgres://" or "postgresql://" URLs.
# This project uses the psycopg (v3) driver, so normalise them.
for _prefix in ("postgres://", "postgresql://"):
    if DATABASE_URL.startswith(_prefix):
        DATABASE_URL = "postgresql+psycopg://" + DATABASE_URL[len(_prefix):]
        break

_is_postgres = DATABASE_URL.startswith("postgresql")
# Set DB_SSLMODE=disable only for a local Postgres without SSL.
_connect_args = {"sslmode": os.getenv("DB_SSLMODE", "require")} if _is_postgres else {}

_engine_kwargs = {"pool_pre_ping": True, "connect_args": _connect_args}
if _is_postgres:
    # Small, recycled pool: hosted poolers (Supabase etc.) allow only a few connections.
    _engine_kwargs.update(
        pool_size=int(os.getenv("DB_POOL_SIZE", "5")),
        max_overflow=int(os.getenv("DB_MAX_OVERFLOW", "5")),
        pool_recycle=280,
        pool_timeout=30,
    )

engine = create_engine(DATABASE_URL, **_engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()