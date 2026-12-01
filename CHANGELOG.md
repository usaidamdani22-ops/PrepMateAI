# Changelog

## V15 - Layout fixes and contact
- Privacy, Terms and Settings pages are now a centred single column on every screen size (`src/fixes.css`).
- Footer wraps cleanly on tablets and phones, with 44px tap targets and iPhone safe-area padding.
- New Contact page (`#/contact`), a Contact link in the navbar and a floating WhatsApp button. Contact details live in one file: `frontend/src/contact.js`.
- Privacy and Terms describe "processing partners" instead of naming vendors.

## V14 - Phone smoothness and installable app
- Navbar blur removed on touch devices; decorative animations pause while scrolling; the particle canvas no longer re-allocates when the address bar moves; the scroll handler reads layout at most twice a second.
- Installable PWA: web manifest, app icons, `robots.txt` and a service worker (`public/sw.js`, production only). The worker never touches `/api/*`, POST requests or other origins.
- `netlify.toml` added with build settings and cache/security headers (frontend only).

## V13 - Admin dashboard rebuilt
- Own responsive layout (stat cards, charts, users table that becomes cards on phones).
- Refresh button, status filter (All / Active / Unverified / Disabled), pagination, chart date labels.
- Fixed: stale search results overwriting newer ones, missing loading/retry states, wrong status badge, empty last page.
- Backend: `status` filter on `/api/admin/users`; role names are grouped case-insensitively; disabling an already-disabled user is a no-op.

## V12 - Adaptive performance
- `src/perf.js` detects weak devices and measures real frame rate; slow devices get `html.lite` / `html.ultra` (same look, heavy effects off). Force with `?lite=1`, reset with `?lite=0`.
- Pages load on demand; first-load JavaScript dropped from ~325 KB to ~258 KB. Google Fonts no longer blocks first paint.

## V11 - Responsive fixes
- Hero text no longer cut off on phones, 3D scene centred, navbar fits 320-360px screens, no zoom-on-focus on iOS, long words wrap.
- Verified from 320px to 2560px with no horizontal scroll.

## V10 - Mobile smoothness
- `perf-mobile.css`: no navbar blur, static background, no 3D tilt on touch, lighter shadows, off-screen sections skipped. Fewer particles at a lower frame rate on phones.

## V9 - Speed
- Removed heavy blur filters and backdrop filters, throttled mouse handlers with `requestAnimationFrame`, paused the hero scene when off-screen, cheaper particle loop.

## V8 - PDF reports
- Interview reports and the Learning Roadmap download as PDF (selectable text, A4, page numbers) in addition to Markdown. jsPDF is loaded only when Download is clicked.
- The built-in PDF font supports Latin characters only; emoji and non-Latin scripts are dropped from PDFs (Markdown keeps them).

## V7 - Navbar redesign and robustness
- Navbar shows only the main tools; account pages (My History, Settings, Admin, Logout) live in an avatar menu; hamburger menu below 960px; keyboard and screen-reader support.
- Error boundary ("Something went wrong" + Reload), 404 page, per-page tab titles, skip-to-content link.
- Particle canvas no longer crashes browsers that block canvas.

## V6 - Fixes and features
- Password fields show a labelled Show/Hide button.
- Fixed random logout after 15 minutes (cookie was not sent when the page used `localhost` and the API `127.0.0.1`).
- Fixed sign-up hijack: the real owner of an inbox re-registering now sets the password (60 s cooldown protects against abuse).
- Unverified login opens the code screen and sends a fresh code.
- Removed "None" showing in roadmap/feedback; mobile navbar fix; return to the same page after re-login; file type/size checked before upload.
- Confirm-password field on sign-up; interview report and roadmap downloads.
- `scripts/check_gemini.py` replaces a test that called the real API.

## V5 - Bug fixes and hardening
- New Show/Hide eye button, Caps Lock warning, password strength meter, weak-password blocklist.
- Per-email login lockout (default 8 failures, 15 min), equal login timing for unknown emails.
- Logout only affects the current device; logout happens only on a real 401, not on network or 5xx errors.
- Autosave no longer collides with evaluation; DOCX tables are read; scanned or encrypted PDFs give a clear message; roadmap output is sanitised.
- Real environment variables now win over a stray `.env` file.
- 60 s timeout on Gemini calls, JSON 500 errors inside CORS, HSTS, Permissions-Policy, `Cache-Control: no-store` on `/api`, request size limit, PDF page limit.
- `/ready` endpoint added; public `/api/db-check` removed; DB pool settings; old OTP and refresh tokens cleaned on startup.

## V4 - Live-readiness
- Scores are calculated on the server; the browser only sends answers.
- Daily AI limits per user (`app/quota.py`, table `ai_usage`); failed AI calls give the slot back.
- Forgot/Reset password; proxy-aware rate limiting (`TRUST_PROXY`); stricter limits on auth endpoints; `JWT_SECRET` must be 32+ characters.
- Settings page (usage, password change, account delete), Admin dashboard, Privacy Policy and Terms pages, per-user roadmap progress.

## V3 - Score consistency
- Resume Analyzer and Job Match share one weighted scoring engine (`app/scoring.py`): must-have x3, important x2, nice-to-have x1; matched = full, partial = half, missing = 0. The AI judges requirements; the percentage is computed by fixed rules.
- Role skill lists are cached so the same resume gives the same score.

## V2 - Advanced update
- Any role can be typed; the AI validates it and generates questions, skills and roadmap for it.
- Level-based questions, calibrated scoring, prompt-injection protection, JSON parsing with retry.
- Friendly error messages only (no provider names); CORS, rate limit and docs switch for production.
- New dark glass UI with 3D hero scene.

## Initial release
- Mock interview, Resume Analyzer and the first database-backed save flow; responsive stylesheet; accessible focus states and reduced-motion support.
