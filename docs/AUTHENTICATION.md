# PDFNext — Authentication Architecture & Setup Guide

## Overview

PDFNext uses a **guest-first, server-authoritative** authentication architecture built on:
- **Password hashing**: Argon2id (`argon2-cffi`).
- **Sessions**: Server-side opaque tokens stored as SHA-256 hashes in `user_sessions` and delivered via `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookies.
- **Public user vs Admin separation**:
  - Public user cookie: `pdfflow_session` (`auth_scope = "user"`).
  - Admin cookie: `pdfflow_admin_session` (`auth_scope = "admin"`), issued exclusively by `/api/v1/admin/auth/login`.
  - Public registration never grants admin privileges.
- **Google OAuth 2.0 / OIDC**: Authorization Code flow with **PKCE (S256)**, `state`, and `nonce` validation.
  - Requests **only** `openid email profile`.
  - Never requests Google Drive scopes during basic sign-in.
- **Email verification & password recovery**: Single-use, SHA-256-hashed, expiring tokens delivered via configurable SMTP (`notification_logs` tracks real delivery outcomes).

## Required Environment Variables

```env
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_OAUTH_REDIRECT_URI=https://yourdomain.com/api/v1/auth/google/callback
AUTH_SECRET=
NEXT_PUBLIC_APP_URL=https://yourdomain.com

SMTP_HOST=
SMTP_PORT=587
SMTP_ENCRYPTION=starttls
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM_NAME=PDFNext
SMTP_FROM_EMAIL=no-reply@yourdomain.com
```

> Never expose `GOOGLE_CLIENT_SECRET`, `AUTH_SECRET`, or `SMTP_PASSWORD` in frontend bundles or `NEXT_PUBLIC_*` variables.

## Google Cloud Console Configuration

1. Open **Google Cloud Console → APIs & Services → Credentials**.
2. Configure **OAuth consent screen** (External or Internal) with basic scopes: `openid`, `email`, `profile`. Do **not** add Drive scopes here.
3. Create **OAuth client ID → Web application**.
4. Add **Authorized JavaScript origins**:
   - `http://localhost:3000` (development)
   - `https://yourdomain.com` (production)
5. Add **Authorized redirect URIs**:
   - `http://localhost:3000/api/v1/auth/google/callback` (development)
   - `https://yourdomain.com/api/v1/auth/google/callback` (production)
6. Copy the **Client ID** and **Client Secret** into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `apps/api/.env` (or `/etc/pdfflow/pdfflow.env` in production).

## SMTP Configuration

You can configure SMTP either via environment variables (above) or inside the PDFNext Admin Panel (`/admin` → Email Settings), where SMTP passwords are encrypted at rest with Fernet derived from `SECRET_KEY`.

Every verification, reset, and password-changed email attempt is recorded in `notification_logs` (`sent`, `failed`, or `skipped_unconfigured`).

## API Endpoints Summary

### Public User Auth (`/api/v1/auth`)
- `GET /providers/status` — returns `{ google_enabled, smtp_configured }`.
- `POST /register` — normalized email, terms check, Argon2id hash, verification email, guest job link.
- `POST /login` — rate-limited, brute-force logged, supports `remember_me` (30d vs 7d).
- `POST /logout` — revokes session and clears `pdfflow_session`.
- `GET /me` — returns profile, verification status, `has_password`, `connected_providers`.
- `POST /link-guest` — transfers guest jobs to authenticated account.
- `POST /verify-email` — consumes single-use verification token.
- `POST /resend-verification` — cooldown (60s) + rate-limited resend.
- `POST /forgot-password` — generic anti-enumeration recovery endpoint.
- `POST /reset-password` — single-use token, revokes ALL active sessions on success.
- `GET /google/start` & `GET /google/callback` — PKCE OIDC sign-in, registration, and linking.
- `PATCH /profile`, `POST /change-password`, `GET /sessions`, `DELETE /sessions/{id}`, `POST /logout-all`, `DELETE /providers/{provider}`, `DELETE /account`, `GET /login-activity`.

### Isolated Admin Auth (`/api/v1/admin`)
- `POST /auth/login` — requires `role == "admin"`, issues `pdfflow_admin_session`.
- `POST /auth/logout` — revokes admin session.
- `GET /auth/me` — returns authenticated admin.
- `GET /users/stats` — total, email/Google, verified/unverified, suspended, failed logins.
- `GET /users/details` — enriched user list without secrets/tokens.
- `POST /users/{user_id}/revoke-sessions` — revokes all sessions for a user (audited).

## Security Controls

- Argon2id password hashing.
- SHA-256 hashing for all session, guest, verification, reset, and OAuth state tokens.
- Origin-based CSRF protection on cookie-authenticated mutations.
- Sliding-window rate limiting on login, registration, resend, forgot/reset password, and admin login.
- Generic password reset & unauthenticated resend responses to prevent email enumeration.
- Last-auth-method protection prevents disconnecting Google when no password is set.
- Sensitive account actions enforce password verification or recent re-authentication.
- No private account/auth/admin routes indexed (`robots: { index: false, follow: false }`).
