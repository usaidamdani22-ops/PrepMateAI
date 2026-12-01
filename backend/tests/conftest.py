import os
import sys
import tempfile
from pathlib import Path

# Environment must be prepared BEFORE the app is imported.
_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["JWT_SECRET"] = "x" * 48
os.environ["GEMINI_API_KEY"] = "test"
os.environ["GEMINI_MODEL"] = "test-model"
os.environ["SMTP_EMAIL"] = "test@example.com"
os.environ["SMTP_PASSWORD"] = "test"
os.environ["RATE_LIMIT_PER_MIN"] = "10000"
os.environ["AUTH_RATE_LIMIT_PER_MIN"] = "10000"
os.environ["DAILY_LIMIT_INTERVIEW"] = "2"
os.environ["DAILY_LIMIT_ROADMAP"] = "1"
os.environ["ADMIN_EMAILS"] = "owner@example.com"

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# SAFETY: the app calls load_dotenv(), which would replace the test values
# above with your REAL backend/.env (real database!). Disable it for tests.
import dotenv  # noqa: E402

dotenv.load_dotenv = lambda *args, **kwargs: False
assert os.environ["DATABASE_URL"].startswith("sqlite"), "Tests must never use a real database"
