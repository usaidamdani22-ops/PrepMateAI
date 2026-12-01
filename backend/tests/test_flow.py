import pytest
from fastapi.testclient import TestClient

from app import auth, interview, roadmap
from app.main import app

PASSWORD = "Str0ng-Pass!"


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:  # runs startup (creates tables)
        yield c


@pytest.fixture()
def mailbox(monkeypatch):
    box = {"verify": {}, "reset": {}}
    monkeypatch.setattr(auth, "send_otp_email", lambda email, code: box["verify"].__setitem__(email, code))
    monkeypatch.setattr(auth, "send_reset_email", lambda email, code: box["reset"].__setitem__(email, code))
    return box


def make_user(client, mailbox, email):
    r = client.post("/api/auth/register", json={"name": "Test User", "email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    r = client.post("/api/auth/verify-otp", json={"email": email, "code": mailbox["verify"][email]})
    assert r.status_code == 200, r.text
    r = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


# ---------------------------------------------------------------- password reset
def test_forgot_and_reset_password(client, mailbox):
    email = "reset@example.com"
    old_headers = make_user(client, mailbox, email)

    # Unknown and known emails get the exact same answer (no account enumeration).
    unknown = client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"})
    known = client.post("/api/auth/forgot-password", json={"email": email})
    assert unknown.status_code == known.status_code == 200
    assert unknown.json() == known.json()
    assert "nobody@example.com" not in mailbox["reset"]
    code = mailbox["reset"][email]

    # Wrong code is rejected, right code works.
    bad = client.post("/api/auth/reset-password", json={"email": email, "code": "000000", "new_password": "Another-Pass-1"})
    assert bad.status_code == 400
    ok = client.post("/api/auth/reset-password", json={"email": email, "code": code, "new_password": "Another-Pass-1"})
    assert ok.status_code == 200, ok.text

    # Code cannot be reused, old password and old sessions stop working.
    again = client.post("/api/auth/reset-password", json={"email": email, "code": code, "new_password": "Third-Pass-123"})
    assert again.status_code == 400
    assert client.post("/api/auth/login", json={"email": email, "password": PASSWORD}).status_code == 401
    assert client.get("/api/auth/me", headers=old_headers).status_code == 401
    assert client.post("/api/auth/login", json={"email": email, "password": "Another-Pass-1"}).status_code == 200


def test_reset_blocks_after_too_many_wrong_codes(client, mailbox):
    email = "bruteforce@example.com"
    make_user(client, mailbox, email)
    client.post("/api/auth/forgot-password", json={"email": email})
    real = mailbox["reset"][email]
    for _ in range(5):
        client.post("/api/auth/reset-password", json={"email": email, "code": "111111" if real != "111111" else "222222", "new_password": "Another-Pass-1"})
    # Even the correct code no longer works: the code was burned.
    r = client.post("/api/auth/reset-password", json={"email": email, "code": real, "new_password": "Another-Pass-1"})
    assert r.status_code == 400


# ---------------------------------------------------------------- interview
QUESTIONS = [f"Question number {i}?" for i in range(1, 11)]


def fake_llm_questions(prompt, as_json=False, temperature=0.6):
    return {"is_valid_role": True, "role": "Data Analyst", "questions": QUESTIONS}


def fake_llm_eval(prompt, as_json=False, temperature=0.6):
    return {
        "evaluations": [
            {"question_number": i + 1, "score": 7, "strengths": ["ok"], "improvements": ["more"],
             "better_answer": "ideal", "key_points": ["k"], "feedback": "fine"}
            for i in range(10)
        ],
        "overall_feedback": "Good", "overall_strengths": ["a"], "overall_weaknesses": ["b"], "recommendations": ["c"],
    }


def test_server_side_scoring_and_protection(client, mailbox, monkeypatch):
    monkeypatch.setattr(interview, "ask_llm", fake_llm_questions)
    alice = make_user(client, mailbox, "alice@example.com")
    bob = make_user(client, mailbox, "bob@example.com")

    started = client.post("/api/interview/questions", json={"role": "data analyst", "level": "Beginner"}, headers=alice)
    assert started.status_code == 200, started.text
    iid = started.json()["interview_id"]
    assert iid  # interview is always stored on the server

    answers = [f"my answer {i}" for i in range(10)]

    # Another user cannot evaluate Alice's interview.
    assert client.post("/api/interview/evaluate-batch", json={"interview_id": iid, "answers": answers}, headers=bob).status_code == 404

    # Empty answers are rejected.
    bad = client.post("/api/interview/evaluate-batch", json={"interview_id": iid, "answers": answers[:9] + [" "]}, headers=alice)
    assert bad.status_code == 422

    monkeypatch.setattr(interview, "ask_llm", fake_llm_eval)
    done = client.post("/api/interview/evaluate-batch", json={"interview_id": iid, "answers": answers}, headers=alice)
    assert done.status_code == 200, done.text
    body = done.json()
    assert body["total_score"] == 70 and body["saved"] is True
    assert body["evaluations"][0]["question"] == QUESTIONS[0]  # question came from the server copy

    # Stored on the server as completed, and cannot be evaluated again.
    detail = client.get(f"/api/interview/history/{iid}", headers=alice).json()
    assert detail["status"] == "completed" and detail["percentage"] == 70
    again = client.post("/api/interview/evaluate-batch", json={"interview_id": iid, "answers": answers}, headers=alice)
    assert again.status_code == 409

    # The old "client sends the score" endpoint no longer exists.
    fake = {"role": "x", "level": "Beginner", "total_score": 100, "percentage": 100, "evaluations": [{}] * 10}
    assert client.post("/api/interview/save", json=fake, headers=alice).status_code in (404, 405)


def test_failed_evaluation_can_be_retried(client, mailbox, monkeypatch):
    monkeypatch.setattr(interview, "ask_llm", fake_llm_questions)
    h = make_user(client, mailbox, "retry@example.com")
    iid = client.post("/api/interview/questions", json={"role": "data analyst", "level": "Beginner"}, headers=h).json()["interview_id"]
    answers = ["a"] * 10

    def boom(*a, **k):
        raise interview.HTTPException(503, "busy")

    monkeypatch.setattr(interview, "ask_llm", boom)
    assert client.post("/api/interview/evaluate-batch", json={"interview_id": iid, "answers": answers}, headers=h).status_code == 503

    monkeypatch.setattr(interview, "ask_llm", fake_llm_eval)
    assert client.post("/api/interview/evaluate-batch", json={"interview_id": iid, "answers": answers}, headers=h).status_code == 200


# ---------------------------------------------------------------- daily limits
def test_interview_daily_limit_and_refund(client, mailbox, monkeypatch):
    h = make_user(client, mailbox, "limit@example.com")
    body = {"role": "data analyst", "level": "Beginner"}

    # AI failures do NOT use up the user's daily slots.
    def boom(*a, **k):
        raise interview.HTTPException(503, "busy")

    monkeypatch.setattr(interview, "ask_llm", boom)
    for _ in range(4):
        assert client.post("/api/interview/questions", json=body, headers=h).status_code == 503

    # Limit is 2 per day (set in conftest): third successful one is refused.
    monkeypatch.setattr(interview, "ask_llm", fake_llm_questions)
    assert client.post("/api/interview/questions", json=body, headers=h).status_code == 200
    assert client.post("/api/interview/questions", json=body, headers=h).status_code == 200
    third = client.post("/api/interview/questions", json=body, headers=h)
    assert third.status_code == 429
    assert "limit" in third.json()["detail"].lower()


def test_roadmap_daily_limit(client, mailbox, monkeypatch):
    h = make_user(client, mailbox, "road@example.com")
    monkeypatch.setattr(
        roadmap, "ask_llm",
        lambda *a, **k: {"is_valid_role": True, "target_role": "Data Analyst", "duration": "3 months",
                         "overview": "x", "phases": [{"phase": "Phase 1", "title": "t", "duration": "1m", "topics": ["a"], "projects": ["b"], "resources": ["c"], "milestone": "m"}],
                         "final_projects": [], "career_tips": []},
    )
    payload = {"target_role": "Data Analyst", "current_level": "Beginner", "available_hours": 2, "current_skills": []}
    assert client.post("/api/learning-roadmap", json=payload, headers=h).status_code == 200
    assert client.post("/api/learning-roadmap", json=payload, headers=h).status_code == 429


def test_requires_login(client):
    assert client.post("/api/interview/questions", json={"role": "x", "level": "Beginner"}).status_code in (401, 403)
