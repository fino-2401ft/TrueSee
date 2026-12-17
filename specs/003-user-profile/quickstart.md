# Quickstart & Acceptance: Roadmap Phase 3 — User Profile

**Feature**: `specs/003-user-profile` | Contracts:
[users.openapi.yaml](./contracts/users.openapi.yaml),
[uploads.openapi.yaml](./contracts/uploads.openapi.yaml),
[mobile-profile-screens.md](./contracts/mobile-profile-screens.md) | Data:
[data-model.md](./data-model.md)

Results of sections A–D go into the Phase 3 completion report.

## Prerequisites

- Phase 2 acceptance still passes (register/login/logout/me).
- Docker DB up; `TrueSeeBE/.env` and `TrueSeeFE/.env` present.
- For **SC-010** (avatar on device): set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
  `CLOUDINARY_API_SECRET` in `TrueSeeBE/.env` (never commit). Text-only profile API tests work
  without them.
- Android physical device; rebuild the Expo dev client after `expo-image-picker` is installed
  (from the space-free path used in prior phases).

## A. Automated checks

```powershell
cd TrueSeeBE
npm ci; npm run prisma:migrate; npm run typecheck; npm run lint; npm run format:check
npm test
npm run test:integration

cd ..\TrueSeeFE
npm ci; npm run typecheck; npm run lint; npm run format:check; npm test
```

Expected: exit 0. Integration includes Users GET/PATCH and Uploads signature cases for
success, validation, unauthenticated, unauthorized (PATCH another user — N/A for `/me`, covered
by absence of cross-user update path + FORBIDDEN if any is attempted), duplicate username, and
`AVATAR_URL_INVALID`. Public allowlist remains health/register/login/refresh only.

## B. API scenarios (backend: `npm run start:dev`)

Base: `/api/v1`. Use two accounts from Phase 2 register.

| # | Steps | Expected |
| --- | --- | --- |
| B1 | As A, `PATCH /users/me` with valid `username`, `displayName` | 200; fields persisted (SC-001 text path) |
| B2 | As A, `PATCH /users/me` with A's username casing variant from another attempt / as B with A's username | 409 `USERNAME_TAKEN` (SC-004) |
| B3 | As A, `GET /users/{A.id}` | 200 with username, displayName, avatarUrl, bio, createdAt; **no** email/password (SC-002) |
| B4 | As B, `GET /users/{A.id}` | Same presentation fields; no privacy field (SC-003) |
| B5 | `GET /users/{A.id}` without token | 401 `UNAUTHENTICATED` (SC-005) |
| B6 | As A, attempt any update path for B's profile | Not available / 403 `FORBIDDEN` (SC-006) |
| B7 | Inspect DB / schema: no privacy column on User | Pass (SC-008) |
| B8 | `POST /uploads/signature` `{ "purpose": "avatar" }` with token | 200 with signature fields **or** 503 `UPLOAD_CONFIG_MISSING` if env unset |
| B9 | `POST /uploads/signature` `{ "purpose": "post" }` | 400 `UPLOAD_PURPOSE_UNSUPPORTED` |
| B10 | With Cloudinary configured: upload image via returned params; `PATCH /users/me` with `secure_url` | 200; `GET` shows `avatarUrl` |
| B11 | `PATCH /users/me` with `avatarUrl` pointing at a random https host | 400 `AVATAR_URL_INVALID` |
| B12 | `GET /auth/me` after B1 | Includes profile fields + email for gate |

## C. Mobile scenarios (physical device)

```powershell
adb reverse tcp:3000 tcp:3000; adb reverse tcp:8081 tcp:8081
cd TrueSeeFE; npx expo start --dev-client --clear
```

| # | Steps | Expected |
| --- | --- | --- |
| C1 | Register new user | Lands on **Profile Complete**, not Home (FR-011a) |
| C2 | Try to navigate away without saving | Stay on gate; no Home/Settings |
| C3 | Save username + display name only; time the run | Home within 2 minutes (SC-001) |
| C4 | Open My Profile; change bio; save; force-close; reopen | Bio persists |
| C5 | Open Settings; Logout online | Login; protected calls fail (SC-007) |
| C6 | Incomplete user on gate; airplane mode; Logout | "You must be online to log out"; stay on gate |
| C7 | Incomplete user on gate; Logout online | Login without completing profile |
| C8 | (Cloudinary configured) Change photo → pick JPEG ≤ 5 MiB → save | Avatar visible on My Profile; no URL field used (SC-010) |
| C9 | Pick oversized or non-image file | Client rejects before upload |
| C10 | As second account, use API/Swagger to `GET` first user's id | Sees username, name, avatar, bio |

## D. Exit criteria checklist (`prd.md` §13 Phase 3)

- [ ] View and edit own profile
- [ ] Other signed-in user sees username, display name, avatar, bio
- [ ] No account-level privacy field on User
- [ ] Spec extras: blocking gate + Logout on gate; avatar via Cloudinary browse upload

## E. Docs

- [ ] README: how to complete profile locally; Cloudinary env vars listed in `.env.example`
- [ ] ARCHITECTURE: UsersModule, UploadsModule (avatar), route tree / gate
- [ ] OpenAPI/Swagger shows Users + Uploads signature
