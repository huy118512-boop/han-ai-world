# Trương Gia Hân — deploy-ready

## 1) GitHub
Create a PRIVATE repository and upload all files in this folder.

Do NOT upload `.env` or any real API key.

## 2) Render
Create a Web Service from the GitHub repository.

Build:
    pip install -r requirements.txt

Start:
    uvicorn main:app --host 0.0.0.0 --port $PORT

Health:
    /health

## 3) Environment Variables
Set these in Render:
- GROQ_API_KEY_1 ... GROQ_API_KEY_7
- ADMIN_KEY
- HOST=0.0.0.0
- GROQ_MODEL (optional)
- GROQ_VISION_MODEL (optional)
- **AUTH_SECRET** (REQUIRED — long random string, e.g. `openssl rand -base64 48`).
  Login tokens are now stateless HMAC-signed tokens (see `auth_core.py`); if
  AUTH_SECRET is not set, the server auto-generates a random one on every
  boot, which invalidates all existing login tokens on every restart/deploy
  — exactly the bug this design was meant to fix. Set it once and never
  change it, or every logged-in user gets signed out.
- AUTH_TOKEN_TTL_SECONDS (optional — token lifetime in seconds, default 30 days)
- ADMIN_USERNAME / ADMIN_PASSWORD (optional — default beta admin account,
  change these if deploying somewhere the defaults could be guessed)

## 4) Access model
The app already has beta registration/login and admin approval gates.
Users can register, but login is rejected until the account is approved.

Important:
A URL is public by itself. Access is restricted by the app's login/approval flow, not by hiding the URL.