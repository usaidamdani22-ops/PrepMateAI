from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from starlette.requests import Request

from app import auth, interview, main as app_main
from app.database import SessionLocal
from app.main import app
from app.models import AIUsage, InterviewHistory, User

PASSWORD = "Str0ng-Pass!"


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def mailbox(monkeypatch):
    box = {}
    monkeypatch.setattr(auth, "send_otp_email", lambda email, code: box.__setitem__(email, code))
    return box


def make_user(client, mailbox, email, name="Test User"):
    assert client.post("/api/auth/register", json={"name": name, "email": email, "password": PASSWORD}).status_code == 200
    assert client.post("/api/auth/verify-otp", json={"email": email, "code": mailbox[email]}).status_code == 200
    r = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    data = r.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]


@pytest.fixture()
def owner(client, mailbox):
    """(auth headers, user) of the admin account (email is listed in ADMIN_EMAILS)."""
    email = "owner@example.com"
    r = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    if r.status_code != 200:
        return make_user(client, mailbox, email, "Owner")
    data = r.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]


# ------------------------------------------------------------------ admin
def test_admin_flag_and_protection(client, mailbox, owner):
    owner_h, owner_user = owner
    user_h, user = make_user(client, mailbox, "plain@example.com")

    assert owner_user["is_admin"] is True and user["is_admin"] is False
    assert client.get("/api/auth/me", headers=owner_h).json()["is_admin"] is True

    # Normal users and anonymous visitors are locked out of every admin route.
    for path in ("/api/admin/stats", "/api/admin/users"):
        assert client.get(path, headers=user_h).status_code == 403
        assert client.get(path).status_code in (401, 403)
    assert client.post(f"/api/admin/users/{user['id']}/status", json={"is_active": False}, headers=user_h).status_code == 403


def test_admin_stats_and_user_list(client, mailbox, owner):
    owner_h, _ = owner

    make_user(client, mailbox, "findme.special@example.com", "Findable Person")

    stats = client.get("/api/admin/stats", headers=owner_h)
    assert stats.status_code == 200, stats.text
    body = stats.json()
    assert body["users"]["total"] >= 3 and body["users"]["verified"] >= 3
    assert len(body["signups_by_day"]) == 14 and len(body["interviews_by_day"]) == 14
    assert sum(d["count"] for d in body["signups_by_day"]) >= 3  # people who signed up today

    found = client.get("/api/admin/users", params={"q": "findme.special"}, headers=owner_h).json()
    assert found["total"] == 1 and found["users"][0]["name"] == "Findable Person"
    # Search characters like % and _ are treated literally, not as wildcards.
    assert client.get("/api/admin/users", params={"q": "%"}, headers=owner_h).json()["total"] == 0


def test_admin_can_disable_and_enable_user(client, mailbox, owner):
    owner_h, _ = owner
    victim_h, victim = make_user(client, mailbox, "victim@example.com")

    assert client.get("/api/auth/me", headers=victim_h).status_code == 200
    off = client.post(f"/api/admin/users/{victim['id']}/status", json={"is_active": False}, headers=owner_h)
    assert off.status_code == 200 and off.json()["is_active"] is False

    # Their existing login stops working right away, and they cannot log in again.
    assert client.get("/api/auth/me", headers=victim_h).status_code == 401
    assert client.post("/api/auth/login", json={"email": "victim@example.com", "password": PASSWORD}).status_code == 403

    assert client.post(f"/api/admin/users/{victim['id']}/status", json={"is_active": True}, headers=owner_h).status_code == 200
    assert client.post("/api/auth/login", json={"email": "victim@example.com", "password": PASSWORD}).status_code == 200


def test_admin_cannot_disable_self_or_missing(client, owner):
    h, me_user = owner
    me = me_user["id"]
    assert client.post(f"/api/admin/users/{me}/status", json={"is_active": False}, headers=h).status_code == 400
    assert client.post("/api/admin/users/999999/status", json={"is_active": False}, headers=h).status_code == 404


# ------------------------------------------------------------------ account
def test_change_password(client, mailbox):
    h, _ = make_user(client, mailbox, "changer@example.com")

    wrong = client.post("/api/account/change-password", json={"current_password": "nope-nope-1", "new_password": "Brand-New-Pass1"}, headers=h)
    assert wrong.status_code == 400  # 400, NOT 401, so the app does not log the person out

    same = client.post("/api/account/change-password", json={"current_password": PASSWORD, "new_password": PASSWORD}, headers=h)
    assert same.status_code == 400

    ok = client.post("/api/account/change-password", json={"current_password": PASSWORD, "new_password": "Brand-New-Pass1"}, headers=h)
    assert ok.status_code == 200, ok.text
    new_h = {"Authorization": f"Bearer {ok.json()['access_token']}"}

    assert client.get("/api/auth/me", headers=h).status_code == 401       # old session ended
    assert client.get("/api/auth/me", headers=new_h).status_code == 200   # this device continues
    assert client.post("/api/auth/login", json={"email": "changer@example.com", "password": PASSWORD}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "changer@example.com", "password": "Brand-New-Pass1"}).status_code == 200


def test_usage_summary(client, mailbox, monkeypatch):
    h, _ = make_user(client, mailbox, "usage@example.com")
    monkeypatch.setattr(interview, "ask_llm", lambda *a, **k: {"is_valid_role": True, "role": "Data Analyst", "questions": [f"Q{i}?" for i in range(10)]})
    assert client.post("/api/interview/questions", json={"role": "data analyst", "level": "Beginner"}, headers=h).status_code == 200

    usage = client.get("/api/account/usage", headers=h).json()["usage"]
    assert usage["interview"]["used"] == 1 and usage["interview"]["limit"] == 2 and usage["interview"]["remaining"] == 1
    assert usage["roadmap"]["used"] == 0 and usage["interview"]["unlimited"] is False


def test_delete_account_removes_everything(client, mailbox, monkeypatch):
    h, user = make_user(client, mailbox, "bye@example.com")
    monkeypatch.setattr(interview, "ask_llm", lambda *a, **k: {"is_valid_role": True, "role": "Data Analyst", "questions": [f"Q{i}?" for i in range(10)]})
    assert client.post("/api/interview/questions", json={"role": "data analyst", "level": "Beginner"}, headers=h).status_code == 200

    wrong = client.post("/api/account/delete", json={"password": "wrong-password"}, headers=h)
    assert wrong.status_code == 400
    assert client.get("/api/auth/me", headers=h).status_code == 200  # still there

    gone = client.post("/api/account/delete", json={"password": PASSWORD}, headers=h)
    assert gone.status_code == 200, gone.text

    assert client.post("/api/auth/login", json={"email": "bye@example.com", "password": PASSWORD}).status_code == 401
    with SessionLocal() as db:
        assert db.query(User).filter(User.id == user["id"]).count() == 0
        assert db.query(InterviewHistory).filter(InterviewHistory.user_id == user["id"]).count() == 0
        assert db.query(AIUsage).filter(AIUsage.user_id == user["id"]).count() == 0


# ------------------------------------------------------------------ rate limiting helpers
def _request(headers, client_ip="10.0.0.9"):
    return Request({"type": "http", "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()], "client": (client_ip, 1234)})


def test_forwarded_header_cannot_be_faked(monkeypatch):
    spoofed = _request({"x-forwarded-for": "1.2.3.4, 203.0.113.7"})

    monkeypatch.setattr(app_main, "TRUST_PROXY", False)
    assert app_main._client_ip(spoofed) == "10.0.0.9"      # header ignored when not behind a proxy

    monkeypatch.setattr(app_main, "TRUST_PROXY", True)
    assert app_main._client_ip(spoofed) == "203.0.113.7"   # only the proxy's own (last) entry is trusted


def test_rate_window():
    app_main._hits.clear()
    assert [app_main._too_many("k", 3, 100.0 + i) for i in range(4)] == [False, False, False, True]
    assert app_main._too_many("k", 3, 100.0 + 61) is False  # window passed


def test_admin_status_filter_and_repeat_toggle(client, mailbox, owner):
    owner_h, _ = owner
    _, victim = make_user(client, mailbox, "filter.me@example.com", "Filter Me")

    def total(status):
        r = client.get("/api/admin/users", params={"status": status, "q": "filter.me"}, headers=owner_h)
        assert r.status_code == 200, r.text
        return r.json()["total"]

    assert total("all") == 1 and total("active") == 1 and total("disabled") == 0
    assert client.post(f"/api/admin/users/{victim['id']}/status", json={"is_active": False}, headers=owner_h).status_code == 200
    # disabling twice is harmless
    assert client.post(f"/api/admin/users/{victim['id']}/status", json={"is_active": False}, headers=owner_h).json()["is_active"] is False
    assert total("disabled") == 1 and total("active") == 0
    assert client.get("/api/admin/users", params={"status": "bogus"}, headers=owner_h).status_code == 422
