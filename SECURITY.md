# Security & Threat Model

This document describes the security boundaries and threat model of **UniOvi Campus Hub & Auto-Sync**.

## 1. Public Demo vs. Private Personal Deployment

- The public repository and demo (`https://uniovi-campus-hub-demo.vercel.app/`) contain **100% synthetic demo data** (fictitious 1st-year 60-ECTS student). No real schedules, grades, enrollment records, or API keys are committed.
- When `web/dist/supabase-config.js` is absent, the SPA runs in client-only **Demo Mode** (`localStorage`), with zero network calls to private backends or `127.0.0.1:4174`.

## 2. Cloud Sync Security (Supabase RLS)

- Optional cloud persistence uses Supabase Auth + PostgreSQL **Row Level Security (RLS)** defined in `web/supabase-setup.sql`.
- Policies restrict `SELECT`, `INSERT`, `UPDATE`, and `DELETE` strictly to `auth.uid() = user_id`.
- `web/dist/auth.js` additionally enforces an `allowedEmail` check when configured for single-owner private deployments.
- Never commit `web/dist/supabase-config.js` or `.env` (both are gitignored).

## 3. Local Bridge Server (`sync/servidor.py`)

When running locally to bridge the web UI with Moodle/Outlook/GoodNotes scrapers:

- **Loopback-only binding:** binds strictly to `127.0.0.1:4174` (never `0.0.0.0`).
- **Per-session CSRF token:** generates a 256-bit random `X-Campus-Token` (`secrets.token_urlsafe(32)`) on startup; all `POST` actions require this token.
- **Host / Origin / Sec-Fetch-Site guards:** rejects cross-site requests and unexpected `Host` or `Origin` headers (verified in `sync/test_catalogo.py`).
- **Strict document allowlist:** `resolve_document()` only serves files explicitly listed in the verified catalog/manifest and validates `Path.resolve().is_relative_to(ROOT)` while rejecting symlinks and path traversal (`../`, `/etc/passwd`).

## 4. Credential Handling for Scrapers (`sync/`)

- **Recommended (macOS):** store credentials in **macOS Keychain**:
  ```bash
  security add-generic-password -U -s "uniovi-campus-hub" -a "tu-correo@uniovi.es" -w
  ```
- **Alternative (cross-platform):** pass `UNIOVI_EMAIL` and `UNIOVI_PASSWORD` via environment variables (or `.env`, chmod `600`, never committed).
- **Legacy fallback:** `~/.uniovi_credentials` with strict `0600` permissions.
- Browser session cookies are stored outside the repository under `~/.local/share/uniovi_moodle/storage_state.json`.
