# PrepMate AI

AI-powered interview preparation: mock interviews, resume analysis, job matching and personalised learning roadmaps.

**Stack:** FastAPI + SQLAlchemy + PostgreSQL (backend), React + Vite (frontend), Google Gemini (AI).

## Features
- **AI Mock Interview** - 10 questions, scoring on the server, history, resume unfinished interviews.
- **Resume Analyzer**, **Job Match** and **Learning Roadmap** (progress is stored per user).
- **Accounts** - email OTP verification, refresh tokens, forgot/reset password, show/hide password.
- **Settings** - today's AI usage, change password, delete account.
- **Admin dashboard** (owner only) - stats, charts, user search, disable/enable users.
- **Daily AI limits** per user to protect your Gemini quota.
- **PDF / Markdown** report downloads, Privacy Policy and Terms pages, installable PWA.

## Project structure
```
PrepMateAI/
  backend/    FastAPI app (app/), tests (tests/), Dockerfile, .env.example
  frontend/   React + Vite app (src/), public assets, .env.example
  netlify.toml  Frontend deployment settings
  CHANGELOG.md  Version history
```

## Prerequisites
- Python 3.12+
- Node.js 20+ (22 recommended)
- A PostgreSQL database (e.g. a free Supabase project)
- A Google Gemini API key
- An SMTP account for OTP emails (Gmail app password works for development)

## 1. Backend
```bash
cd backend
python -m venv venv
# Windows:  .\venv\Scripts\Activate.ps1      macOS/Linux:  source venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env        # Windows: Copy-Item .env.example .env
```
Fill in `backend/.env`:

| Variable | Meaning |
|---|---|
| `DATABASE_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL` | Database and AI |
| `JWT_SECRET` | At least 32 random characters |
| `SMTP_*` | Used for OTP and password-reset emails |
| `ADMIN_EMAILS` | Verified accounts with these emails get the Admin page |
| `DAILY_LIMIT_*` | Per-user daily limit for each feature (default 5) |
| `QUOTA_EXEMPT_EMAILS` | Accounts with no limit (for testing) |

Generate a `JWT_SECRET`:
```bash
python -c "import secrets; print(secrets.token_hex(32))"
```
Run:
```bash
uvicorn app.main:app --reload
```
Check `http://127.0.0.1:8000/health` (server is up), `/ready` (database is reachable) and `/docs` (API docs).
Database tables are created automatically on first start; no manual migration is needed.

Optional: verify your Gemini key with `python scripts/check_gemini.py`.

## 2. Frontend
```bash
cd frontend
cp .env.example .env        # set VITE_API_URL
npm install
npm run dev
```
`VITE_API_URL` is `http://localhost:8000` locally and your real API URL in production. Owner contact details shown on the Contact, Privacy and Terms pages are set in `frontend/src/contact.js`.

Use `localhost` consistently in the browser and in `VITE_API_URL` (mixing `localhost` and `127.0.0.1` stops the login cookie from being sent).

## 3. Admin dashboard
1. Set `ADMIN_EMAILS=your-email@example.com` in `backend/.env` and restart the backend.
2. Register with that email, verify the OTP and log in.
3. An **Admin** item appears in the user menu (`#/admin`). Other users do not see it and the server rejects them.

## 4. Tests
Tests use their own environment and never touch the real database.
```bash
cd backend && python -m pip install -r requirements-dev.txt && python -m pytest tests -q
cd frontend && npm test
```

## Going live
1. Create fresh secrets (database password, Gemini key, SMTP password, `JWT_SECRET`).
2. Backend environment:
```
ALLOWED_ORIGINS=https://app.yourdomain.com
COOKIE_SECURE=true
DISABLE_DOCS=true
TRUST_PROXY=true     # only behind Render / Railway / Nginx / Cloudflare
```
3. Host the frontend and backend on the same site (`app.domain.com` and `api.domain.com`). For completely different domains use `COOKIE_SAMESITE=none` (HTTPS required).
4. Set `VITE_API_URL` to the real API URL, then `npm run build` in `frontend/`.
5. Use a transactional email provider (Brevo, Resend, SES) instead of Gmail.
6. Start command: `uvicorn app.main:app --host 0.0.0.0 --port 8000` with **one worker**. A `backend/Dockerfile` is included. Use `/health` (or `/ready`) as the host's health check.
7. Enable daily backups on your database.
8. Privacy Policy and Terms are templates: review them and add the governing law for your country after legal advice.

Netlify hosts the **frontend only** (`netlify.toml`). Set `VITE_API_URL` as a Netlify environment variable and host the backend elsewhere (Render, Railway, Fly.io).

## Known limitations
- Rate limiting is kept in server memory, so each worker counts separately (daily AI limits live in the database and are always accurate).
- Payments are not implemented yet; the plan/limit foundation is in place.
- No database migration tool (Alembic) yet.

## Security notes
- Never commit `.env` files. `.gitignore` already excludes them; only `.env.example` files are tracked.
- Rotate any key that was ever shared outside your team.
