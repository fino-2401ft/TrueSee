---

description: "Task list for Roadmap Phase 2 — Registration, Login, Logout"
---

# Tasks: Roadmap Phase 2 — Registration, Login, Logout

**Input**: Design documents from `specs/002-user-auth/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**DEMO MODE (owner 2026-11-26)**: test-first tasks deferred; implement production code for demo. **Tests**: REQUIRED (Constitution VII; spec FR-015). Write each test task first and run it to
see it fail before doing the implementation tasks it covers.

**Organization**: Tasks are grouped by user story so each story can be implemented and verified
independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story from spec.md (US1–US4)
- Paths are relative to the repository root `TrueSee/`

## Path Conventions

- Backend: `TrueSeeBE/src/`, `TrueSeeBE/test/unit/`, `TrueSeeBE/test/integration/`, `TrueSeeBE/prisma/`
- Mobile: `TrueSeeFE/app/` (routes only), `TrueSeeFE/src/{domain,application,infrastructure,presentation}/`, `TrueSeeFE/__tests__/`
- Backend files use ESM `.js` import extensions, as in Phase 1

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Owner approval gate, the new dependencies, and configuration. Version pins come from
research.md § Dependency justification.

- [X] T001 Give the owner the pre-implementation report required by Constitution XI, without editing files: current repository structure and stack, phases already done, Phase 2 and its exit criteria (quickstart.md § D), and any conflicts with `prd.md` or the constitution. Then confirm that the owner has approved the items in plan.md "Owner approvals requested with this plan"; if any item is rejected, stop and update plan.md and research.md before continuing (Constitution III, XI)
- [X] T002 Add `argon2` 0.45.2 (exact) to `TrueSeeBE/package.json` with `npm install --save-exact`, and confirm the prebuilt binary loads on Windows (`node -e "import('argon2')"`) (research R1)
- [X] T003 [P] Install the mobile dependencies in `TrueSeeFE/` with `npx expo install expo-router expo-secure-store react-native-screens react-native-safe-area-context expo-linking expo-constants`, then `npm install --save-exact zustand@5.1.0`; confirm the versions in `TrueSeeFE/package.json` match research.md R12–R14 and commit `TrueSeeFE/package-lock.json`
- [X] T004 [P] Add the four `AUTH_*` variables with their defaults and ranges from research R11 to `TrueSeeBE/src/config/env.schema.ts` (the minimum is 1 second, so integration tests can use 1–2-second values), and extend `TrueSeeBE/test/unit/config/env.schema.spec.ts` (tests first) with default, override, 1-second and out-of-range (0, above the maximum) cases
- [X] T005 [P] Document the `AUTH_*` variables as commented defaults, with no secrets, in `TrueSeeBE/.env.example` (FR-017)
- [X] T006 [P] Configure `TrueSeeFE/app.json`: set `scheme` to `truesee`, and add the `expo-router` and `expo-secure-store` plugins next to the existing `expo-build-properties` plugin (research R12, R14)

**Checkpoint**: `npm ci`, `typecheck`, `lint` and the existing tests still pass in both projects.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, error handling, deny-by-default guard, the session core, and the mobile router
skeleton. Every story depends on these.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Backend — schema and shared plumbing

- [X] T007 Add the `User`, `AuthSession` and `FailedSignInAttempt` models and the `SessionRevokedReason` enum to `TrueSeeBE/prisma/schema.prisma`, following data-model.md:
  - `User.id`, `User.email` (unique), `User.passwordHash`, `User.createdAt`, `User.updatedAt`;
  - `AuthSession.id`, `AuthSession.userId` (indexed FK, cascade), `AuthSession.accessTokenHash` (unique), `AuthSession.accessExpiresAt`, `AuthSession.refreshTokenHash` (unique), `AuthSession.refreshExpiresAt`, `AuthSession.createdAt`, `AuthSession.rotatedAt`, `AuthSession.revokedAt`, `AuthSession.revokedReason`;
  - `FailedSignInAttempt.id`, `FailedSignInAttempt.email` (no FK), `FailedSignInAttempt.attemptedAt`, with the `(email, attemptedAt)` index.
- [X] T008 Generate the migration `TrueSeeBE/prisma/migrations/<timestamp>_auth/migration.sql` with `prisma migrate dev --name auth --create-only` against the local database, review the SQL (timestamptz columns, unique indexes, cascade), then apply it with `npm run prisma:migrate` (depends on T007)
- [X] T009 [P] Add the research R9 codes to `TrueSeeBE/src/common/error-codes.ts`
- [ ] T010 [P] Write tests in `TrueSeeBE/test/unit/common/http-exception.filter.spec.ts` (tests first) covering:
  - an `AppError` mapping to its status and code;
  - the `Retry-After` header being set when present;
  - the Phase 1 `NOT_FOUND` and `INTERNAL_ERROR` behaviour staying unchanged.
- [X] T011 Create `TrueSeeBE/src/common/app-error.ts` (code, HTTP status, optional headers) and map it in `TrueSeeBE/src/common/http-exception.filter.ts` (depends on T009, T010)
- [ ] T012 [P] Write `TrueSeeBE/test/unit/common/zod-validation.pipe.spec.ts` (tests first) covering:
  - a body that is not an object, or has wrong types, maps to `VALIDATION_FAILED`;
  - a per-field code mapping hook (used for `EMAIL_INVALID` and `PASSWORD_POLICY_VIOLATION`);
  - failure messages never include the input values.
- [X] T013 Implement `TrueSeeBE/src/common/zod-validation.pipe.ts` (research R8) (depends on T011, T012)
- [X] T014 [P] Add `passwordHash` and `email` to `REDACT_KEYS` in `TrueSeeBE/src/logging/redaction.ts`, with tests first in `TrueSeeBE/test/unit/logging/redaction.spec.ts` (research R18)
- [ ] T015 [P] Add a table-truncation helper (`User`, `AuthSession`, `FailedSignInAttempt`, cascade) to `TrueSeeBE/test/integration/create-test-app.ts`, and allow per-test `AUTH_*` overrides in `TrueSeeBE/test/integration/setup-env.ts`

### Backend — tokens, session core, guard

- [ ] T016 [P] Write `TrueSeeBE/test/unit/auth/tokens.spec.ts` (tests first) covering:
  - tokens are 43 base64url characters;
  - two generated tokens differ;
  - `hashToken` is deterministic 64-character hex, matching the format of data-model.md `AuthSession.accessTokenHash` and `AuthSession.refreshTokenHash`.
- [X] T017 [P] Implement the pure `generateToken()` and `hashToken()` functions with `node:crypto` in `TrueSeeBE/src/auth/tokens.ts` (research R2) (depends on T016)
- [X] T018 Create the `AuthRepository` port (interface plus Prisma implementation) in `TrueSeeBE/src/auth/auth.repository.ts`: user create and find by email or id; session create, find by access or refresh hash, conditional rotate (`updateMany` where `refreshTokenHash` equals the old value), revoke one, revoke all active for a user (in a transaction); failed-attempt insert, count in window, delete for email, delete older than (depends on T008)
- [ ] T019 Write `TrueSeeBE/test/unit/auth/session.service.spec.ts` (tests first) against an in-memory `AuthRepository` fake and a fake clock. Cover:
  - issue sets both expiries from `AUTH_ACCESS_TTL_SECONDS` and `AUTH_REFRESH_TTL_SECONDS`, per data-model.md `AuthSession.accessExpiresAt` and `AuthSession.refreshExpiresAt`;
  - issue supersedes earlier active sessions with `revokedReason = SUPERSEDED`;
  - rotate replaces both hashes and sets `rotatedAt`;
  - a replayed old refresh token gives `INVALID_REFRESH_TOKEN`;
  - expired, revoked or superseded sessions give `INVALID_REFRESH_TOKEN`;
  - of two concurrent rotations, exactly one succeeds;
  - `authenticate(accessToken)` rejects expired, revoked and unknown tokens;
  - revoke sets `revokedReason = LOGOUT` (research R3).
- [X] T020 Implement `TrueSeeBE/src/auth/session.service.ts` (issue, rotate, authenticate, revoke) following the data-model.md `AuthSession` state transitions (depends on T017, T018, T019)
- [X] T021 [P] Create `TrueSeeBE/src/common/public.decorator.ts` (`@Public()`) and `TrueSeeBE/src/common/current-session.decorator.ts` (injects `{ sessionId, userId }`)
- [ ] T022 Write `TrueSeeBE/test/unit/auth/access-token.guard.spec.ts` (tests first) covering:
  - `@Public()` handlers pass;
  - a missing, malformed (not `Bearer`) or rejected token throws `UNAUTHENTICATED`;
  - a valid token attaches the session to the request.
- [X] T023 Implement `TrueSeeBE/src/auth/access-token.guard.ts` (research R10) (depends on T020, T021, T022)
- [X] T024 Create `TrueSeeBE/src/auth/auth.module.ts` providing `AuthRepository`, `SessionService` and the guard as `APP_GUARD`; import it in `TrueSeeBE/src/app.module.ts`; mark `GET /health` with `@Public()` in `TrueSeeBE/src/health/health.controller.ts`; confirm the Phase 1 health and 404 integration tests still pass (depends on T023)
- [X] T025 [P] Add `addBearerAuth()` to the Swagger builder in `TrueSeeBE/src/app.setup.ts`

### Mobile — domain, infrastructure, router skeleton

- [ ] T026 [P] Write `TrueSeeFE/__tests__/domain/auth.test.ts` (tests first) covering:
  - `validateEmail` and `validatePassword` follow the data-model.md validation summary for `User.email`, and the 8–128 length, letter and digit rules (including empty and whitespace-only input);
  - `messageForError` maps every code to its text in the contracts/mobile-auth-screens.md code-to-message table, including the `Retry-After` minutes rounding and the network and unknown fallbacks.
- [X] T027 [P] Implement `TrueSeeFE/src/domain/auth.ts`: the `AuthUser`, `StoredSession` and `AuthErrorCode` types, the two validators and `messageForError`. It must be pure, with no React, Expo or fetch imports (depends on T026)
- [ ] T028 [P] Write `TrueSeeFE/__tests__/infrastructure/secureSessionStore.test.ts` (tests first, with `expo-secure-store` mocked) covering:
  - save, load and clear use key `truesee.auth.session` with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`;
  - an invalid or unparsable value loads as `null` and deletes the key;
  - load gives up after 3 seconds and returns `null`.

  These follow data-model.md § Device, fields `accessToken`, `accessExpiresAt`, `refreshToken`, `refreshExpiresAt`, `user.id` and `user.email`.
- [X] T029 Implement `TrueSeeFE/src/infrastructure/secureSessionStore.ts` (the `SessionStore` port, research R14). It stores and validates the fields from data-model.md § Device: `accessToken`, `accessExpiresAt`, `refreshToken`, `refreshExpiresAt`, `user.id` and `user.email` (depends on T027, T028)
- [ ] T030 [P] Write `TrueSeeFE/__tests__/infrastructure/authApi.test.ts` (tests first, with `fetch` mocked) covering:
  - each of `register`, `login`, `refresh`, `logout` and `me` sends the request shapes in contracts/auth.openapi.yaml;
  - successful responses are parsed;
  - error envelopes become a typed `AuthApiError` with `code` and `retryAfterSeconds`;
  - the 10-second timeout and network failures map to a `NETWORK` error.
- [X] T031 Implement `TrueSeeFE/src/infrastructure/authApi.ts` (the `AuthApi` port), using the base URL from `TrueSeeFE/src/infrastructure/config.ts` (depends on T027, T030)
- [ ] T032 [P] Write `TrueSeeFE/__tests__/application/authStore.test.ts` (tests first) covering:
  - the store starts in `restoring`;
  - it moves between `signedOut` and `signedIn` following the data-model.md client auth state diagram;
  - it never holds a token field.
- [X] T033 Implement `TrueSeeFE/src/application/authStore.ts` with `zustand/vanilla`, and the `useAuthStore` hook in `TrueSeeFE/src/presentation/useAuthStore.ts` (research R13) (depends on T032)
- [X] T034 Switch `TrueSeeFE/package.json` `main` to `expo-router/entry`. Create `TrueSeeFE/app/_layout.tsx`, which builds the dependencies (config, `authApi`, `secureSessionStore`, the store) and renders a `Stack`. Create `TrueSeeFE/app/index.tsx`, which redirects by status. Delete `TrueSeeFE/App.tsx`, `TrueSeeFE/index.ts`, `TrueSeeFE/src/presentation/AppShellScreen.tsx` and `TrueSeeFE/__tests__/presentation/AppShellScreen.test.tsx`; keep the health domain, application and infrastructure files and their tests (research R16) (depends on T029, T031, T033)
- [X] T035 Create the route group layouts `TrueSeeFE/app/(auth)/_layout.tsx` (redirects to `/home` when `signedIn`) and `TrueSeeFE/app/(app)/_layout.tsx` (redirects to `/login` when not `signedIn`), using `Redirect`/`replace` so Home never returns to Login with Back (contracts/mobile-auth-screens.md § Routes) (depends on T034)

**Checkpoint**: The backend boots with the migration applied, and every non-public route returns
401 `UNAUTHENTICATED`. The mobile app bundles under Expo Router. All tests pass.

---

## Phase 3: User Story 1 — Register a new account (Priority: P1) 🎯 MVP

**Goal**: Create an account with email and password and land directly on Home with a session.

**Independent Test**: Register a new email and see Home with the id and email. Registering the
same email in a different case fails with `EMAIL_ALREADY_REGISTERED`. The database holds only an
`$argon2id$` hash (quickstart B1–B4, B12, C2).

### Tests for User Story 1 ⚠️

- [ ] T036 [P] [US1] Write `TrueSeeBE/test/unit/auth/email.spec.ts` (tests first): `normalizeEmail` trims and lowercases, and validation follows data-model.md `User.email` (format, ≤ 254)
- [ ] T037 [P] [US1] Write `TrueSeeBE/test/unit/auth/password-policy.spec.ts` (tests first) covering the data-model.md validation summary rules for the register password: 7 characters fail, 8 pass, 129 fail; letters only fail; digits only fail; whitespace only fails; the value is not trimmed
- [ ] T038 [P] [US1] Write `TrueSeeBE/test/unit/auth/password.service.spec.ts` (tests first) covering:
  - the hash starts with `$argon2id$` (data-model.md `User.passwordHash`);
  - verify accepts the correct password and rejects a wrong one;
  - the dummy-hash verify returns `false` (research R6).
- [ ] T039 [P] [US1] Write `TrueSeeBE/test/integration/auth-register.spec.ts` (tests first) covering:
  - 201 with an `AuthResponse` body matching contracts/auth.openapi.yaml;
  - a mixed-case email is stored lowercased;
  - 400 `EMAIL_INVALID` for a missing or malformed email;
  - 400 `PASSWORD_POLICY_VIOLATION`;
  - 400 `VALIDATION_FAILED` for a non-object body and for a body with an unknown field (for example `username`, research R20);
  - 409 `EMAIL_ALREADY_REGISTERED` for a different-case duplicate;
  - two parallel registers of the same email create exactly one `User` row;
  - the stored `passwordHash` is not the plain text (SC-007);
  - the returned access token works on a protected route once `me` exists (T054). Until then, assert that an `AuthSession` row exists.
- [ ] T040 [P] [US1] Write `TrueSeeFE/__tests__/application/register.test.ts` (tests first, fake `AuthApi` and `SessionStore`) covering:
  - local validation runs before any network call;
  - on success the session is saved, then the store becomes `signedIn`;
  - on an API or network error, nothing is saved and the status stays `signedOut`.
- [ ] T041 [P] [US1] Write `TrueSeeFE/__tests__/presentation/RegisterScreen.test.tsx` (tests first) covering:
  - the testIDs from contracts/mobile-auth-screens.md § RegisterScreen;
  - the password hint text;
  - submit is disabled while pending, so a double tap sends one call;
  - the error text for `EMAIL_ALREADY_REGISTERED` and the network case;
  - the "I already have an account" link goes to `/login`.

### Implementation for User Story 1

- [X] T042 [P] [US1] Implement `normalizeEmail` and the email schema in `TrueSeeBE/src/auth/email.ts` (data-model.md `User.email`) (depends on T036)
- [X] T043 [P] [US1] Implement `TrueSeeBE/src/auth/password-policy.ts` (FR-019, research R7) (depends on T037)
- [X] T044 [P] [US1] Implement `TrueSeeBE/src/auth/password.service.ts` with Argon2id defaults and a dummy hash computed once at startup (research R1, R6) (depends on T038)
- [X] T045 [US1] Create `TrueSeeBE/src/auth/auth.schemas.ts` (a `.strict()` Zod `registerSchema`, so unknown body fields return `VALIDATION_FAILED` per research R20, with per-field code mapping to `EMAIL_INVALID` and `PASSWORD_POLICY_VIOLATION`) and `TrueSeeBE/src/auth/auth.dto.ts` (Swagger `RegisterRequest`, `User`, `TokenPair` and `AuthResponse` classes per contracts/auth.openapi.yaml) (depends on T042, T043)
- [X] T046 [US1] Implement `AuthService.register` in `TrueSeeBE/src/auth/auth.service.ts`:
  - create the user with the normalized email and hash;
  - map Prisma `P2002` to `EMAIL_ALREADY_REGISTERED`;
  - issue a session through `SessionService` (which supersedes any older one);
  - log only `userId`.

  (depends on T044, T045, T020)
- [X] T047 [US1] Add the `POST /auth/register` handler (`@Public()`, 201) to a thin `TrueSeeBE/src/auth/auth.controller.ts` and register the controller in `TrueSeeBE/src/auth/auth.module.ts`; make T039 pass (depends on T046)
- [X] T048 [US1] Implement the `register` use case in `TrueSeeFE/src/application/register.ts` (depends on T040, T027)
- [X] T049 [US1] Implement `TrueSeeFE/src/presentation/RegisterScreen.tsx` and the route `TrueSeeFE/app/(auth)/register.tsx`; on success, `router.replace('/home')` (depends on T041, T048, T035)
- [ ] T050 [P] [US1] Write `TrueSeeFE/__tests__/presentation/HomeScreen.test.tsx` (tests first; display only): it shows `home-user-id` and `home-user-email` from the store
- [X] T051 [US1] Implement `TrueSeeFE/src/presentation/HomeScreen.tsx` (id and email; the Logout button arrives in US3) and the route `TrueSeeFE/app/(app)/home.tsx` (depends on T050, T035)

**Checkpoint**: The register integration suite and the Register and Home screen tests are green;
register works through Swagger (quickstart B1–B4, B12). The on-device demo (quickstart C2) runs
at the end of US2, when the Login entry screen exists: the MVP is US1 + US2 (owner decision
2026-11-23).

---

## Phase 4: User Story 2 — Sign in and reach protected capabilities (Priority: P1)

**Goal**: Sign in, call `me`, stay signed in through a silent refresh, and enforce the per-email
failure limit.

**Independent Test**: Sign in and call `me`. Wrong credentials and an unknown email return the
same `INVALID_CREDENTIALS`. After 5 failures the next attempt returns 429. The refresh token
rotates and a replay is rejected. A force-close keeps the user signed in (quickstart B5–B9, C3,
C6, C9).

### Tests for User Story 2 ⚠️

- [ ] T052 [P] [US2] Write `TrueSeeBE/test/unit/auth/sign-in-limiter.service.spec.ts` (tests first, fake repository and fake clock) covering the data-model.md `FailedSignInAttempt.email` and `FailedSignInAttempt.attemptedAt` window rules:
  - the 5th failure is still recorded and the 6th check is locked;
  - a failure exactly at the window edge has dropped out;
  - `Retry-After` is the remaining seconds, minimum 1;
  - a locked check inserts no row;
  - success clears the email's rows;
  - old rows are pruned.
- [ ] T053 [P] [US2] Write `TrueSeeBE/test/integration/auth-login.spec.ts` (tests first) covering:
  - 200 `AuthResponse`, with a mixed-case email accepted;
  - 401 `INVALID_CREDENTIALS` for a wrong password and for an unknown email, with identical bodies apart from `requestId` (SC-003, 10 attempts across both cases spread over two emails);
  - 400 `VALIDATION_FAILED`;
  - 429 `TOO_MANY_SIGN_IN_ATTEMPTS` with a `Retry-After` header on the 6th attempt even with the correct password (SC-004);
  - with `AUTH_LOGIN_WINDOW_SECONDS=2`, login succeeds again after waiting 2 seconds;
  - 400 `VALIDATION_FAILED` for a body with an unknown field (research R20).
- [ ] T054 [P] [US2] Write `TrueSeeBE/test/integration/auth-me.spec.ts` (tests first) covering:
  - 200 `User` with a valid token;
  - 401 `UNAUTHENTICATED` for no token, a malformed header and an unknown token;
  - with `AUTH_ACCESS_TTL_SECONDS=1`, the access token returns 401 after waiting 2 seconds (SC-008).
- [ ] T055 [P] [US2] Write `TrueSeeBE/test/integration/auth-refresh.spec.ts` (tests first) covering:
  - 200 `TokenPair` with both tokens different from the old ones;
  - replaying the old refresh token returns 401 `INVALID_REFRESH_TOKEN`;
  - the new access token works on `me`;
  - with `AUTH_REFRESH_TTL_SECONDS=1`, the refresh token returns 401 `INVALID_REFRESH_TOKEN` after waiting 2 seconds;
  - 400 `VALIDATION_FAILED` for a missing `refreshToken`;
  - two parallel refreshes with the same token give exactly one 200.
- [ ] T056 [P] [US2] Write `TrueSeeFE/__tests__/infrastructure/authorizedFetch.test.ts` (tests first) covering:
  - the bearer header is attached;
  - on 401 `UNAUTHENTICATED`, it refreshes once, saves the rotated pair and retries once;
  - concurrent 401s share one refresh call (single-flight);
  - if the refresh returns `INVALID_REFRESH_TOKEN`, it clears the stored session and the store becomes `signedOut`;
  - a network failure or timeout, on the request or on the refresh, returns a `NETWORK` error and leaves the stored session and the store **unchanged** (US4-4);
  - it never retries more than once (research R15).
- [ ] T057 [P] [US2] Write `TrueSeeFE/__tests__/application/signIn.test.ts` and `TrueSeeFE/__tests__/application/loadCurrentUser.test.ts` (tests first) covering:
  - sign-in saves the session, then becomes `signedIn`;
  - failure keeps no partial state;
  - `loadCurrentUser` updates the store user on 200;
  - `loadCurrentUser` returns `offline` on a `NETWORK` error and keeps the cached user signed in.
- [ ] T058 [P] [US2] Write `TrueSeeFE/__tests__/presentation/LoginScreen.test.tsx` (tests first) covering:
  - the testIDs from contracts/mobile-auth-screens.md § LoginScreen;
  - submit is disabled while pending or while a field is empty;
  - the messages for `INVALID_CREDENTIALS`, `TOO_MANY_SIGN_IN_ATTEMPTS` (minutes) and the network case;
  - the error clears on edit;
  - "Create an account" goes to `/register`;
  - the `backend-status` line renders the three Phase 1 connection states.

### Implementation for User Story 2

- [X] T059 [US2] Implement `TrueSeeBE/src/auth/sign-in-limiter.service.ts` (check, record failure, clear) using `AUTH_LOGIN_MAX_FAILURES` and `AUTH_LOGIN_WINDOW_SECONDS` (research R5) (depends on T052, T018)
- [X] T060 [US2] Implement `AuthService.login` in `TrueSeeBE/src/auth/auth.service.ts`:
  - check the limiter first and throw 429 with a `Retry-After` header when locked;
  - for an unknown email, verify against the dummy hash;
  - on failure, record it and throw `INVALID_CREDENTIALS`;
  - on success, clear failures and issue a session (superseding older ones).

  Also add `AuthService.refresh` (`SessionService.rotate`) and `AuthService.me`. (depends on T059, T044, T020)
- [X] T061 [US2] Add `loginSchema` and `refreshSchema` (`.strict()`, shape only, per the data-model.md validation summary) to `TrueSeeBE/src/auth/auth.schemas.ts`, and the `LoginRequest` and `RefreshRequest` DTOs to `TrueSeeBE/src/auth/auth.dto.ts` (depends on T045)
- [X] T062 [US2] Add the handlers `POST /auth/login` (`@Public()`, 200), `POST /auth/refresh` (`@Public()`, 200) and `GET /auth/me` (protected, `@CurrentSession()`) to `TrueSeeBE/src/auth/auth.controller.ts`, with Swagger `@ApiBearerAuth` on `me`; make T053–T055 pass and finish the T039 protected-route assertion (depends on T060, T061)
- [X] T063 [US2] Implement `TrueSeeFE/src/infrastructure/authorizedFetch.ts` (single-flight refresh, research R15) (depends on T056, T029, T031, T033)
- [X] T064 [US2] Implement the `signIn` use case in `TrueSeeFE/src/application/signIn.ts` and the `loadCurrentUser` use case (calls `me` through `authorizedFetch`) in `TrueSeeFE/src/application/loadCurrentUser.ts` (depends on T057, T063)
- [X] T065 [US2] Implement `TrueSeeFE/src/presentation/BackendStatusLine.tsx`, reusing `checkBackendStatus` and `connectionState` from Phase 1, plus `TrueSeeFE/src/presentation/LoginScreen.tsx` and the route `TrueSeeFE/app/(auth)/login.tsx`; on success, `router.replace('/home')` (depends on T058, T064, T035)
- [X] T066 [US2] Make `TrueSeeFE/src/presentation/HomeScreen.tsx` call `loadCurrentUser` on mount so the session is confirmed against the server. On an `offline` result, show `home-offline-notice` with `home-retry`, which repeats the check (contracts/mobile-auth-screens.md § Splash / init and § HomeScreen). Write the tests first in `TrueSeeFE/__tests__/presentation/HomeScreen.test.tsx`: the note appears on `offline`; Retry hides it on 200; Retry on a server rejection ends on `/login` (US4-4) (depends on T064, T051)

**Checkpoint (MVP = US1 + US2)**: Login, `me`, refresh rotation and the rate limit are green in
integration tests. On the device, register and login reach Home, and the app survives a
force-close and access expiry (quickstart C2, C3, C6, C9, C12).

---

## Phase 5: User Story 3 — Sign out and protect the next user on the device (Priority: P1)

**Goal**: Logout revokes the server session and wipes local identity. A login on another device
signs out the first one.

**Independent Test**: After logout, `me` and refresh with the old tokens both fail, and a second
account on the same device sees only its own email. A second login invalidates the first session
(quickstart B10–B11, C4–C5, C7).

### Tests for User Story 3 ⚠️

- [ ] T067 [P] [US3] Write `TrueSeeBE/test/integration/auth-logout.spec.ts` (tests first) covering:
  - 204, after which `me` with the same access token returns 401 `UNAUTHENTICATED` and refresh with its refresh token returns 401 `INVALID_REFRESH_TOKEN` (SC-005);
  - 401 `UNAUTHENTICATED` without a token;
  - after logout, the same credentials can log in again (US3-4).
- [ ] T068 [P] [US3] Write `TrueSeeBE/test/integration/auth-single-session.spec.ts` (tests first) covering:
  - login as S1, then log in again as S2: S1's access and refresh tokens are both rejected and S2 works (US3-5);
  - a register followed by a login behaves the same way;
  - the S1 row has `revokedReason = SUPERSEDED`, per data-model.md `AuthSession.revokedReason`.
- [ ] T069 [P] [US3] Write `TrueSeeFE/__tests__/application/signOut.test.ts` (tests first) covering:
  - on 204, it clears the stored session and resets the store to `signedOut` with no user;
  - on a 401 whose refresh is rejected, it ends signed out (session already dead on the server);
  - on a network failure or timeout, it returns `offline` and leaves the stored session and the store **unchanged** (research R4, US3-6);
  - on a 5xx, it returns `failed` and leaves the session unchanged.
- [ ] T070 [P] [US3] Extend `TrueSeeFE/__tests__/presentation/HomeScreen.test.tsx` (tests first) covering:
  - `home-logout` is disabled while pending and ends on `/login` after 204;
  - when offline, Home stays, `home-logout-error` shows "You must be online to log out.", and a later successful retry ends on `/login` (US3-6);
  - after user A logs out and user B signs in, only B's id and email render and the Login fields start empty (FR-011, SC-005).

### Implementation for User Story 3

- [X] T071 [US3] Implement `AuthService.logout` (`SessionService.revoke` with `LOGOUT`) in `TrueSeeBE/src/auth/auth.service.ts`, and add the handler `POST /auth/logout` (protected, 204) to `TrueSeeBE/src/auth/auth.controller.ts`; make T067 and T068 pass (depends on T062)
- [X] T072 [US3] Implement the `signOut` use case in `TrueSeeFE/src/application/signOut.ts`, calling `logout` through `authorizedFetch` and returning `signedOut`, `offline` or `failed` per the contracts/mobile-auth-screens.md § HomeScreen logout table (depends on T069, T063, T029, T033)
- [X] T073 [US3] Add the Logout button and `home-logout-error` to `TrueSeeFE/src/presentation/HomeScreen.tsx`; on `signedOut`, `router.replace('/login')`; on `offline` or `failed`, stay on Home and show the matching message (depends on T070, T072)

**Checkpoint**: Logout and single-session suites are green. On the device, quickstart C4, C5, C7
and C10 pass.

---

## Phase 6: User Story 4 — Open the app into the right auth gate (Priority: P2)

**Goal**: A cold start shows Login or Home with no flash of the wrong screen, and recovers from a
revoked stored session.

**Independent Test**: A fresh install shows the loading screen, then Login. After login, a cold
start opens on Home. A stored session that the server revoked ends on Login. An unreachable
server opens on Home with the offline note (quickstart C1, C3, C7, C11).

### Tests for User Story 4 ⚠️

- [ ] T074 [P] [US4] Write `TrueSeeFE/__tests__/application/restoreSession.test.ts` (tests first) covering:
  - no stored session leads to `signedOut`;
  - an invalid stored session leads to `signedOut` with the key cleared;
  - a stored session leads to `signedIn` with the cached user;
  - the status never stays in `restoring` after the 3-second cap.
- [ ] T075 [P] [US4] Write `TrueSeeFE/__tests__/app/authGate.test.tsx` (tests first) with `expo-router/testing-library` `renderRouter`, covering:
  - `loading-screen` renders while restoring, and neither Login nor Home renders before the check finishes;
  - no session leads to `/login`;
  - a stored session leads to `/home` with no Login render in between;
  - a stored session whose `me` and refresh both return 401 leads to `/login`;
  - a stored session with the server unreachable leads to `/home` with `home-offline-notice` (US4-4);
  - while signed in, deep-linking to `/register` redirects to `/home`.

### Implementation for User Story 4

- [X] T076 [US4] Implement the `restoreSession` use case in `TrueSeeFE/src/application/restoreSession.ts` (depends on T074, T029, T033)
- [X] T077 [US4] Create `TrueSeeFE/src/presentation/LoadingScreen.tsx` (testID `loading-screen`: the "TrueSee" name and an `ActivityIndicator`). In `TrueSeeFE/app/_layout.tsx`, run `restoreSession` on mount and render `LoadingScreen` instead of the route stack while the status is `restoring` (research R19; contracts/mobile-auth-screens.md § Splash / init). Do not use `SplashScreen` APIs or add `expo-splash-screen`. Make T075 pass (depends on T075, T076, T066)

**Checkpoint**: All four stories pass their tests. A cold start behaves correctly on the device.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Allowlist proof, documentation, device rebuild, full acceptance and phase report.

- [ ] T078 Write and pass `TrueSeeBE/test/integration/public-routes.spec.ts`: enumerate the registered routes through Nest's `DiscoveryService` and metadata scanner, and assert that the `@Public()` set equals exactly `GET /health`, `POST /auth/register`, `POST /auth/login` and `POST /auth/refresh`; also assert that every other route returns 401 without a token (research R10, FR-009, SC-008)
- [ ] T079 [P] Write a test that asserts no log line emitted during the register, login, refresh and logout integration flows contains the password, a token, or the email in plain text, in `TrueSeeBE/test/integration/auth-logging.spec.ts` (research R18, Constitution V)
- [X] T080 [P] Update `README.md`: a "Register your first user" section (Swagger or app), the `AUTH_*` variable table with defaults, and a note that the Android dev client must be rebuilt after Phase 2 native modules, from `C:\work\TrueSeeFE` (FR-017)
- [X] T081 [P] Update `ARCHITECTURE.md`: the AuthModule overview, the session model (opaque tokens, rotation, single session, logout blocked while offline, offline start-up with the cached user), the route tree, and that D3 and D4 are now installed (Constitution X)
- [ ] T082 Run every quality gate in both projects (`typecheck`, `lint`, `format:check`, unit and integration tests) and fix any findings; push to `main` with Conventional Commits and confirm CI is green (FR-016)
- [ ] T083 Rebuild and install the Android dev client from `C:\work\TrueSeeFE` (`npx expo run:android -PreactNativeArchitectures=arm64-v8a` after `npm ci`) on the physical device (quickstart Prerequisites)
- [ ] T084 Execute quickstart.md sections B (B1–B12) and C (C1–C12) on the physical device and record the results (FR-015)
- [X] T085 Confirm scope: no Phase 3+ tables, endpoints, screens or dependencies; `prd.md`, `.specify/` and `.cursor/` are untouched; no `.env` is committed (FR-018, Constitution I, XI)
- [X] T086 Write `specs/002-user-auth/phase-completion-report.md` (test counts, device model and Android version, quickstart results, deviations, risks, and a note that the plan's p95 < 500 ms auth target is not measured until Roadmap Phase 16 per Constitution IX) and **stop for owner confirmation** before Phase 3

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 (owner approval) blocks everything else.
- **Foundational (Phase 2)**: depends on Setup. It blocks all user stories.
- **US1 (Phase 3)**: depends on Foundational.
- **US2 (Phase 4)**: depends on Foundational. It uses `password.service` (T044) and `auth.schemas` (T045) from US1.
- **US3 (Phase 5)**: depends on US2's controller (T062), `authorizedFetch` (T063) and the Home screen (T051).
- **US4 (Phase 6)**: depends on `loadCurrentUser` (T064/T066) from US2.
- **Polish (Phase 7)**: depends on all four stories.

### User Story Dependencies

```text
Setup → Foundational ─┬─► US1 (register) ─┬─► US2 (login/me/refresh) ─┬─► US3 (logout/single session)
                      │                    │                           └─► US4 (auth gate)
                      └────────────────────┘ (US2 reuses US1 password service and schemas)
```

### Within Each User Story

- Tests are written first and must fail before implementation.
- Pure functions come before services, services before controllers, and the use case before its screen.
- Backend and mobile tasks within a story can proceed in parallel once their ports exist.

### Parallel Opportunities

- **Setup**: T003, T004, T005 and T006 in parallel after T002.
- **Foundational**:
  - T009, T010, T012, T014, T015 and T016 in parallel;
  - mobile T026, T028, T030 and T032 in parallel with all the backend work.
- **US1**: tests T036–T041 and T050 in parallel; implementation T042–T044 in parallel.
- **US2**: tests T052–T058 in parallel; backend T059–T062 alongside mobile T063–T065.
- **US3**: tests T067–T070 in parallel; T071 (backend) alongside T072–T073 (mobile).
- **US4**: T074 and T075 in parallel.
- **Polish**: T079, T080 and T081 in parallel.

---

## Parallel Example: User Story 2

```text
# Tests first, all at once:
Task: "Sign-in limiter unit tests in TrueSeeBE/test/unit/auth/sign-in-limiter.service.spec.ts"
Task: "Login integration tests in TrueSeeBE/test/integration/auth-login.spec.ts"
Task: "Me integration tests in TrueSeeBE/test/integration/auth-me.spec.ts"
Task: "Refresh integration tests in TrueSeeBE/test/integration/auth-refresh.spec.ts"
Task: "authorizedFetch tests in TrueSeeFE/__tests__/infrastructure/authorizedFetch.test.ts"
Task: "LoginScreen tests in TrueSeeFE/__tests__/presentation/LoginScreen.test.tsx"

# Then backend and mobile implementation in parallel streams:
Task: "Sign-in limiter in TrueSeeBE/src/auth/sign-in-limiter.service.ts"
Task: "authorizedFetch in TrueSeeFE/src/infrastructure/authorizedFetch.ts"
```

---

## Implementation Strategy

### MVP First (User Stories 1 + 2, owner decision 2026-11-23)

1. Phase 1 Setup, including the pre-implementation report and owner approval in T001.
2. Phase 2 Foundational.
3. Phase 3 US1: register through the API, with the Register and Home screens built and tested.
4. Phase 4 US2: login, `me`, refresh and rate limit. The app now opens on Login with a Register link.
5. **STOP and VALIDATE**: quickstart B1–B9, B12, C2, C3, C6, C9 and C12 on the device.

### Incremental Delivery

1. US1 + US2 → the MVP: register and login work on the device.
2. US3 → logout (blocked while offline) and single session (the `prd.md` Phase 2 exit criterion).
3. US4 → loading screen, cold-start gate and offline start-up.
4. Polish → docs, device acceptance, phase report, **stop for owner**.

Commit after each task or logical group using Conventional Commits (`feat(auth): …`,
`test(auth): …`, `docs: …`).

---

## Notes

- Never put tokens in the Zustand store, logs, AsyncStorage or SQLite; only in SecureStore (FR-007).
- Clients branch on `error.code` only (FR-002).
- Do not edit `prd.md`, `.specify/` or `.cursor/` during implementation.
- After native modules are added, Metro alone is not enough: the dev client must be rebuilt (T083).
