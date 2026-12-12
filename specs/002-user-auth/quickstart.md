# Quickstart & Acceptance: Roadmap Phase 2 — Registration, Login, Logout

**Feature**: `specs/002-user-auth` | Contracts: [auth.openapi.yaml](./contracts/auth.openapi.yaml),
[mobile-auth-screens.md](./contracts/mobile-auth-screens.md) | Data: [data-model.md](./data-model.md)

This guide proves the phase exit criteria. The results of sections A–D go into the Phase 2
completion report.

## Prerequisites

- The Phase 1 setup works: Docker running, `docker compose up -d db`, and `TrueSeeBE/.env` and
  `TrueSeeFE/.env` created from their `.env.example` files.
- `TrueSeeBE/.env` may set the four `AUTH_*` variables (research R11). The defaults apply when
  they are absent; no secret is needed.
- An Android physical device is connected over USB, with `adb devices` showing it.
- The Android dev client is **rebuilt** after the new native modules are installed. Build it from
  the space-free copy `C:\work\TrueSeeFE` with `-PreactNativeArchitectures=arm64-v8a`, as in
  Phase 1.

## A. Automated checks (run locally; CI runs the same)

```powershell
cd TrueSeeBE
npm ci; npm run prisma:migrate; npm run typecheck; npm run lint; npm run format:check
npm test                    # unit
npm run test:integration    # Supertest against truesee_test

cd ..\TrueSeeFE
npm ci; npm run typecheck; npm run lint; npm run format:check; npm test
```

Expected: everything exits 0. The integration suite includes, for **each** of register, login,
refresh, logout and me, the success, validation-failure and unauthenticated cases, plus
rate-limit cases for login (FR-015). The public-route enumeration test passes with exactly
`health`, `register`, `login` and `refresh`.

## B. API scenarios (backend running: `npm run start:dev`)

Use Swagger at `http://localhost:3000/api/docs` or any HTTP client. Base URL: `/api/v1`.

| # | Steps | Expected |
| --- | --- | --- |
| B1 | Register `demo1@example.com` / `secret123` | 201 with `user` and `tokens` (SC-001) |
| B2 | Register `Demo1@Example.com` / `secret123` | 409 `EMAIL_ALREADY_REGISTERED` |
| B3 | Register `bad-email` / `secret123` | 400 `EMAIL_INVALID` |
| B4 | Register `demo2@example.com` / `password` | 400 `PASSWORD_POLICY_VIOLATION` |
| B5 | `GET /auth/me` with the B1 access token | 200 with `id`, `email` = `demo1@example.com` (SC-002) |
| B6 | `GET /auth/me` with no token | 401 `UNAUTHENTICATED` (SC-008) |
| B7 | Login with `demo1@example.com` / `wrong1234`, then `nobody@example.com` / `wrong1234` | Both 401 `INVALID_CREDENTIALS` (SC-003) |
| B8 | Login with a wrong password until the 5th failure, then with the **correct** password | 6th attempt: 429 `TOO_MANY_SIGN_IN_ATTEMPTS` with a `Retry-After` header (SC-004) |
| B9 | Refresh with refresh token R1 from a fresh login; then refresh again with R1 | First: 200 with new tokens R2; second: 401 `INVALID_REFRESH_TOKEN` |
| B10 | Logout with the current access token; then `me` with the same token; then refresh with its refresh token | 204; 401 `UNAUTHENTICATED`; 401 `INVALID_REFRESH_TOKEN` (SC-005) |
| B11 | Login as session S1, then login again as S2; call `me` with the S1 access token and refresh with the S1 refresh token | Both 401; S2 still works (single session) |
| B12 | `docker compose exec db psql -U truesee -d truesee -c "select email, left(\"passwordHash\", 10) from \"User\";"` | Every hash starts with `$argon2id$`; no plain text (SC-007) |

For B8, wait 15 minutes or truncate `FailedSignInAttempt` to unlock before continuing.

## C. Mobile scenarios (physical device)

```powershell
adb reverse tcp:3000 tcp:3000; adb reverse tcp:8081 tcp:8081
cd TrueSeeFE; npx expo start --dev-client --clear
```

`TrueSeeFE/.env` uses `EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:3000/api/v1`.

| # | Steps | Expected |
| --- | --- | --- |
| C1 | Fresh install, open the app | Splash, a brief TrueSee loading screen, then Login with "Server: connected" and a "Create an account" link (US4-1) |
| C2 | Register a new email with a valid password; time the run | Home shows id and email; no verify step; under 2 minutes (US1-1, SC-001) |
| C3 | Force-close and reopen | Home without a password prompt (US2-5, SC-006) |
| C4 | Logout | Login screen with empty fields (US3-1) |
| C5 | Login as user B on the same device | Home shows **only** user B's id and email (US3-3, SC-005) |
| C6 | Set `AUTH_ACCESS_TTL_SECONDS=30`, restart the backend, sign in, wait more than 30 s, then reopen the app | Home still loads and `me` succeeds through a silent refresh (SC-006) |
| C7 | Sign in as B on the device, then log in as B through Swagger (acting as a second device); reopen the app | Back on Login (US3-5) |
| C8 | Turn on airplane mode, try to sign in | "Cannot reach the server…"; still on Login (network edge case) |
| C9 | Enter a wrong password 6 times | 6th attempt shows "Too many attempts…" |
| C10 | Signed in on Home, turn on airplane mode, tap Logout | Stays on Home with "You must be online to log out."; turn airplane mode off and tap Logout again to reach Login (US3-6) |
| C11 | Signed in, force-close, turn on airplane mode, reopen | Loading screen, then Home with the saved id and email and "Offline — can't reach server" with Retry; not signed out. Turn airplane mode off and tap Retry: the note disappears (US4-4) |
| C12 | From the Login screen with an existing account, time sign-in until Home shows the id from `me` | Under 1 minute (SC-002) |

## D. Phase exit checks

- [ ] A passes locally and in CI on `main`.
- [ ] B1–B12 pass.
- [ ] C1–C12 pass on the physical device; record the device model and Android version.
- [ ] `README.md` explains how to register the first user and lists the `AUTH_*` variables
      (FR-017).
- [ ] No Phase 3+ table, endpoint, screen or dependency was added (FR-018).
- [ ] Phase report written; **stop and wait for owner confirmation** before Phase 3.
