"""Tests for the V5 hardening changes."""
import io

import pytest
from docx import Document
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import auth, roadmap
from app.files import extract_text
from app.main import app

PASSWORD = "Str0ng-Pass!"


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def mailbox(monkeypatch):
    box = {"verify": {}, "reset": {}}
    monkeypatch.setattr(auth, "send_otp_email", lambda email, code: box["verify"].__setitem__(email, code))
    monkeypatch.setattr(auth, "send_reset_email", lambda email, code: box["reset"].__setitem__(email, code))
    return box


def register_and_verify(client, mailbox, email):
    assert client.post("/api/auth/register", json={"name": "Hard Test", "email": email, "password": PASSWORD}).status_code == 200
    assert client.post("/api/auth/verify-otp", json={"email": email, "code": mailbox["verify"][email]}).status_code == 200


# ------------------------------------------------------------------ passwords
@pytest.mark.parametrize("weak", ["password123", "12345678", "aaaaaaaa", "Pakistan123"])
def test_weak_passwords_are_rejected(client, weak):
    r = client.post("/api/auth/register", json={"name": "Weak One", "email": "weak@example.com", "password": weak})
    assert r.status_code == 422


# ------------------------------------------------------------------ login lockout
def test_login_locks_after_repeated_failures(client, mailbox, monkeypatch):
    email = "lockme@example.com"
    register_and_verify(client, mailbox, email)
    monkeypatch.setattr(auth, "LOGIN_MAX_FAILS", 3)

    for _ in range(3):
        assert client.post("/api/auth/login", json={"email": email, "password": "wrong-pass-1"}).status_code == 401

    # Even the CORRECT password is refused while locked.
    locked = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert locked.status_code == 429

    auth._failed_logins.pop(email, None)  # simulate the lock expiring
    assert client.post("/api/auth/login", json={"email": email, "password": PASSWORD}).status_code == 200


def test_successful_login_clears_failures(client, mailbox, monkeypatch):
    email = "clearfails@example.com"
    register_and_verify(client, mailbox, email)
    monkeypatch.setattr(auth, "LOGIN_MAX_FAILS", 3)

    for _ in range(2):
        client.post("/api/auth/login", json={"email": email, "password": "wrong-pass-1"})
    assert client.post("/api/auth/login", json={"email": email, "password": PASSWORD}).status_code == 200
    assert email not in auth._failed_logins


# ------------------------------------------------------------------ logout
def test_logout_revokes_the_refresh_token(client, mailbox):
    email = "logout@example.com"
    register_and_verify(client, mailbox, email)
    assert client.post("/api/auth/login", json={"email": email, "password": PASSWORD}).status_code == 200
    assert client.post("/api/auth/refresh").status_code == 200  # cookie works
    saved = client.cookies.get("prepmate_refresh")
    assert saved

    assert client.post("/api/auth/logout").status_code == 200

    # Even if someone kept a copy of the cookie, the server must refuse it now.
    client.cookies.clear()
    client.cookies.set("prepmate_refresh", saved, path="/api/auth")
    assert client.post("/api/auth/refresh").status_code == 401
    client.cookies.clear()


# ------------------------------------------------------------------ endpoints
def test_public_db_check_is_gone_and_ready_works(client):
    assert client.get("/api/db-check").status_code == 404
    assert client.get("/ready").status_code == 200
    assert client.get("/health").json()["status"] == "healthy"


def test_security_headers_present(client):
    r = client.get("/health")
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert "Permissions-Policy" in r.headers


# ------------------------------------------------------------------ roadmap cleaning
def test_roadmap_output_is_cleaned():
    messy = {
        "target_role": None,
        "duration": 5,
        "overview": "ok",
        "phases": [
            {"phase": "Phase 1", "title": "Basics", "topics": ["a", 5, None, {"x": 1}, "  "], "projects": "not a list"},
            "garbage",
        ],
        "final_projects": None,
        "career_tips": ["tip"],
    }
    out = roadmap._clean_roadmap(messy, "Data Analyst")
    assert out["target_role"] == "Data Analyst"
    assert len(out["phases"]) == 1
    assert out["phases"][0]["topics"] == ["a", "5"]
    assert out["phases"][0]["projects"] == []
    assert out["final_projects"] == []


# ------------------------------------------------------------------ resume file reading
def _docx_bytes(with_table=True):
    doc = Document()
    doc.add_paragraph("Sara Ahmed, Data Analyst")
    if with_table:
        table = doc.add_table(rows=1, cols=2)
        table.cell(0, 0).text = "Skills"
        table.cell(0, 1).text = "python, sql, power bi"
    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def test_docx_tables_are_read():
    text = extract_text(_docx_bytes(), "cv.docx")
    assert "power bi" in text


@pytest.mark.parametrize(
    "content,name",
    [(b"hello", "fake.pdf"), (b"hello", "fake.docx"), (b"hi", "notes.txt")],
)
def test_bad_files_get_a_friendly_400(content, name):
    with pytest.raises(HTTPException) as exc:
        extract_text(content, name)
    assert exc.value.status_code == 400


# ---------------------------------------------------------------- sign-up takeover
def test_second_signup_of_unverified_email_replaces_password(monkeypatch):
    """Whoever registers an unverified email first must not be able to keep choosing its password."""
    from fastapi.testclient import TestClient
    from app import auth
    from app.main import app
    import time

    sent = {}
    monkeypatch.setattr(auth, "send_otp_email", lambda email, code: sent.__setitem__(email, code))
    email = "takeover@example.com"
    with TestClient(app) as c:
        assert c.post("/api/auth/register", json={"name": "Attacker", "email": email, "password": "Attacker-Pass-1"}).status_code == 200
        # Inside the 60 second cooldown the repeat request is refused and changes nothing.
        refused = c.post("/api/auth/register", json={"name": "Owner", "email": email, "password": "Owner-Pass-1234"})
        assert refused.status_code == 429
        # After the cooldown the real owner's sign-up wins.
        monkeypatch.setattr(auth, "OTP_RESEND_SECONDS", 0)
        assert c.post("/api/auth/register", json={"name": "Owner", "email": email, "password": "Owner-Pass-1234"}).status_code == 200
        assert c.post("/api/auth/verify-otp", json={"email": email, "code": sent[email]}).status_code == 200
        assert c.post("/api/auth/login", json={"email": email, "password": "Attacker-Pass-1"}).status_code == 401
        assert c.post("/api/auth/login", json={"email": email, "password": "Owner-Pass-1234"}).status_code == 200


def test_interview_lists_drop_null_and_nested_items():
    from app import interview
    assert interview.clean_list(["a", None, 5, {"x": 1}, ["y"], "  "]) == ["a", "5"]
    assert interview.clean_list("not a list") == []
