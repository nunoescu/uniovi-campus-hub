# Security, Data Privacy & Threat Model

This document describes the security boundaries, data storage lifecycle, synchronization conflict handling, and threat model of **UniOvi Campus Hub & Auto-Sync**.

---

## 1. Public Demo vs. Private Personal Deployment

- The public repository and demo (`https://uniovi-campus-hub-demo.vercel.app/`) contain **100% synthetic demo data** (fictitious 1st-year 60-ECTS student). Automated checks in `web/tests/e2e.smoke.cjs` verify that no personal identifiers are rendered.
- When `web/dist/supabase-config.js` is absent, the SPA runs strictly in client-only **Demo Mode** (`localStorage`), making zero network calls to private backends or `127.0.0.1:4174`.

---

## 2. Data Inventory: What Is Stored, Where & How to Delete It

| Data Domain | Browser `localStorage` Key | Cloud Storage (Optional) | How to Export / Delete |
| :--- | :--- | :--- | :--- |
| Tasks, deadlines & history | `campus_hub_v1` | `public.user_app_data.data.hub` | Export/Import JSON in **Historial y copias**, or clear site data in browser settings |
| Schedule group preferences | `campus_preferences_v2` | `public.user_app_data.data.preferences` | Reset button in **Elegir grupos** or clear site data |
| Grades & simulations | `campus_evaluations_v1` | `public.user_app_data.data.evaluations` | Clear individual inputs or clear site data |
| Study sessions & Pomodoro | `campus_study_v1` | `public.user_app_data.data.study` | Delete individual sessions in **Control de estudio** |
| Class attendance marks | `campus_attendance_v1` | `public.user_app_data.data.attendance` | Toggle off in session details or clear site data |
| Last campus/mail check | `campus_review_v1`, `outlook_review_v1` | `public.user_app_data.data.review` | Local browser storage; wipe via browser site data |

To delete cloud data when using Supabase, execute `DELETE FROM public.user_app_data WHERE user_id = auth.uid();` (permitted by the `DELETE` RLS policy) or delete the user in Supabase Auth (`ON DELETE CASCADE`).

---

## 3. Cloud Sync Security & Multi-Device Conflict Handling (Supabase RLS)

- **Row Level Security:** `web/supabase-setup.sql` enables RLS on `public.user_app_data` and enforces `auth.uid() = user_id` across all four operations (`SELECT`, `INSERT`, `UPDATE`, `DELETE`).
- **Single-owner guard:** `web/dist/auth.js` additionally checks `allowedEmail` when configured for personal single-user deployments.
- **Conflict resolution & offline resilience:**
  - **Per-subject `updatedAt` resolution:** evaluations merge per subject comparing numeric `updatedAt` timestamps so a stale tab on a desktop never overwrites a newer grade entered on mobile.
  - **Idempotent unions:** tasks, history entries, and study sessions merge by unique ID without losing completed items; empty task lists are blocked from overwriting non-empty cloud state.
  - **Offline queue:** if a save occurs while `navigator.onLine === false` or during a transient network failure, `auth.js` marks a pending sync and automatically flushes on the browser `online` event.
  - **Limitation:** simultaneous edits to the *exact same subject's grade* while both devices are offline resolve via last-write-wins (`updatedAt`).

---

## 4. Local Bridge Server (`sync/servidor.py`)

When running locally to bridge the web UI with Moodle/Outlook/GoodNotes scrapers:

- **Loopback-only binding:** binds strictly to `127.0.0.1:4174` (never `0.0.0.0`). Remote HTTPS deployments never probe `127.0.0.1:4174`.
- **Per-session CSRF token:** generates a 256-bit random `X-Campus-Token` (`secrets.token_urlsafe(32)`) on startup; all `POST` actions require this token.
- **Host / Origin / Sec-Fetch-Site guards:** rejects cross-site requests and unexpected `Host` or `Origin` headers (verified in `sync/test_catalogo.py`).
- **Strict document allowlist:** `resolve_document()` only serves files explicitly listed in the verified catalog/manifest and validates `Path.resolve().is_relative_to(ROOT)` while rejecting symlinks and path traversal (`../`, `/etc/passwd`).

---

## 5. Credential Handling for Scrapers (`sync/`)

- **Recommended (macOS):** store credentials in **macOS Keychain**:
  ```bash
  security add-generic-password -U -s "uniovi-campus-hub" -a "tu-correo@uniovi.es" -w
  ```
- **Alternative (cross-platform):** pass `UNIOVI_EMAIL` and `UNIOVI_PASSWORD` via environment variables (or `.env`, chmod `600`, gitignored).
- **Legacy fallback:** `~/.uniovi_credentials` with strict `0600` permissions.
- Browser session cookies are stored outside the repository under `~/.local/share/uniovi_moodle/storage_state.json`.
