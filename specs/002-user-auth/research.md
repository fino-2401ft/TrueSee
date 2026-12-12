# Research: Roadmap Phase 2 — Registration, Login, Logout

**Feature**: `specs/002-user-auth` | **Date**: 2026-11-23 | **Plan**: [plan.md](./plan.md)

Every "NEEDS CLARIFICATION" raised while filling the plan's Technical Context is resolved below.
Each entry uses **Decision / Rationale / Alternatives considered**. Version numbers were checked
against the npm registry and the Expo SDK 58 `bundledNativeModules.json` on 2026-11-23.

---

## R1. Password hashing algorithm and library

- **Decision**: Argon2id through the `argon2` package (0.45.2), with the library defaults for
  Argon2id (memory 64 MiB, 3 passes, parallelism 4). Hash strings are stored in PHC format, so the
  parameters live inside each hash and can be raised later without a schema change.
- **Rationale**: Constitution V and FR-003 allow Argon2 or bcrypt. Argon2id is the current OWASP
  first choice. `argon2` ships prebuilt binaries for Windows x64 and Linux x64 (CI) on Node 22, so
  no compiler is needed. It has no 72-byte input limit, unlike bcrypt.
- **Alternatives considered**:
  - `bcrypt` 6.0.0: also native, but truncates input at 72 bytes and is the older choice.
  - `bcryptjs` 3.0.3: pure JavaScript, so there is no native build risk, but it is several
    times slower per hash and blocks the event loop.
  - `@node-rs/argon2` 2.2.2: equivalent quality, but with a smaller maintainer base than `argon2`.

## R2. Access and refresh credential format

- **Decision**: Both credentials are **opaque random tokens**: 32 bytes from
  `node:crypto.randomBytes`, base64url-encoded (43 characters). The server stores only their
  SHA-256 hashes on the `AuthSession` row. A request is authenticated by hashing the presented
  bearer token, looking up the session, and checking `revokedAt IS NULL` and
  `accessExpiresAt > now`.
- **Rationale**:
  - The spec needs **immediate** invalidation. SC-005 requires that after logout 100% of `me`
    calls fail, and US3-5 requires that a login on device 2 signs out device 1. A self-contained
    JWT would remain valid for up to 15 minutes after revocation unless every request checked
    the database anyway. Once the database is checked on every request, the JWT adds nothing.
  - Adds no dependency and needs no signing secret, so `.env` gains no new secret (Constitution V).
  - SHA-256 without salt is enough because the tokens are 256-bit random values, not passwords.
- **Alternatives considered**:
  - JWT access token plus opaque refresh token (`@nestjs/jwt` 12.0.5). Rejected: it adds a
    dependency and a secret, and still needs a per-request session lookup to meet SC-005.
  - JWT without a session lookup. Rejected: it cannot meet SC-005 or US3-5 within the 15-minute
    access lifetime.

## R3. Session model: single session, rotation, replay

- **Decision**: There is one `AuthSession` row per issued session.
  - **Register / login**: in one transaction, every active session of the user is revoked
    (`revokedReason = SUPERSEDED`) and a new one is created. This enforces one active session
    per account (FR-006, US3-5).
  - **Refresh**: in one transaction, the session is found by `refreshTokenHash`; the server checks
    that it is not revoked and not expired, then replaces **both** token hashes and both expiry
    times on the same row. The old refresh token no longer matches any row, so a replay is
    rejected with `INVALID_REFRESH_TOKEN`. The row update is conditional on the old hash
    (`updateMany where refreshTokenHash = old`), so of two concurrent refreshes with the same
    token exactly one succeeds.
  - **Logout**: the session from the current access token is revoked (`revokedReason = LOGOUT`).
  - The refresh lifetime is a fixed 7 days from the **refresh**, i.e. each rotation grants 7 new
    days. This is a sliding window, matching "stays signed in while the refresh remains valid".
- **Rationale**: This is the simplest model that meets FR-006, the rotation and replay edge case,
  and single-session behaviour, with a single table.
- **Alternatives considered**:
  - A token-family table with reuse detection, which revokes the whole family when an old token
    is replayed. Rejected as more than the spec needs. The spec only requires that a replay is
    rejected; it can be added later.
  - An absolute 7-day cap from the original login. Rejected because the spec does not ask for it,
    and it would sign demo users out mid-week.

## R4. Logout when the device is offline

- **Decision** (owner decision 2026-11-23, spec FR-010 and US3-6): logout is a protected
  endpoint (`POST /auth/logout`, bearer access token, sent through `authorizedFetch`). The
  client removes local credentials **only after the server has answered**:
  - **204**: delete the stored session, reset the store, and go to Login.
  - **401 that refresh cannot fix**: the session is already dead on the server, so do the same
    as for 204.
  - **Network failure or 10-second timeout**: keep the stored session and the store unchanged,
    stay on Home, and show "You must be online to log out" with Retry.
  - **Any other error (5xx)**: keep the session and show "Something went wrong. Please try
    again."
- **Rationale**: a successful logout always revokes the session on the server, so a token left
  on a lost device can never outlive a logout. Constitution V fixes the public allowlist, so
  logout stays a protected route.
- **Alternatives considered**:
  - Best-effort: clear locally and ignore a server failure. Rejected by the owner, because the
    server session would stay usable for up to 7 days.
  - Keeping a hidden "pending revocation" token and retrying later. Rejected because it keeps a
    credential on the device after logout.

## R5. Sign-in rate limiting

- **Decision**: A database table `FailedSignInAttempt (email, attemptedAt)`, keyed by the
  **normalized email** whether or not an account exists.
  - Before verifying the password, the server counts rows for that email in the last
    `AUTH_LOGIN_WINDOW_SECONDS` (default 900). If the count is at least
    `AUTH_LOGIN_MAX_FAILURES` (default 5), it returns 429 `TOO_MANY_SIGN_IN_ATTEMPTS` with a
    `Retry-After` header: the seconds until the oldest counted failure leaves the window.
  - The check runs before password verification. This matches US2-3 ("with any password"), and
    a locked request costs no Argon2 work.
  - A wrong password or an unknown email inserts one row.
  - A successful sign-in deletes that email's rows.
  - Rows older than the window are deleted for that email on each check, so the table stays small.
- **Rationale**: The limit is per email (FR-005), not per IP, so a generic per-IP throttler does
  not fit. A table survives restarts and works for more than one backend instance. No dependency
  is needed.
- **Alternatives considered**:
  - `@nestjs/throttler` 6.8.0: per-route and per-IP by default; per-email limiting would need a
    custom tracker and storage anyway.
  - An in-memory `Map`: lost on restart and wrong with more than one instance.
  - Redis: a new service, not in the approved stack for this phase.
- **Known trade-off**: anyone who knows an email can lock that account's sign-in for 15 minutes.
  This is inherent to per-email limits and is accepted for a capstone demo. A per-IP limit can be
  added later.

## R6. Timing equality for unknown email and wrong password

- **Decision**: When the email is unknown, the server still runs `argon2.verify` against a
  constant dummy hash computed once at startup, then returns `INVALID_CREDENTIALS`.
- **Rationale**: FR-004 requires the same error for both cases. Equal work keeps the response
  time from revealing whether an account exists.
- **Alternatives considered**: returning early for unknown emails. Rejected because it allows
  account enumeration by timing.

## R7. Email and password validation

- **Decision**:
  - **Email**: the input is trimmed and lowercased, then validated with Zod `z.email()` and a
    maximum of 254 characters. The **normalized** value is stored, under a unique index.
  - **Password**: 8 to 128 characters, at least one ASCII letter `[A-Za-z]` and one digit `[0-9]`.
    It is not trimmed. Empty or whitespace-only input fails the letter/digit rule (spec edge case).
    The maximum of 128 limits the cost of hashing very long inputs.
  - **Login** checks shape only (non-empty strings, max lengths), not the password policy, so a
    password that does not meet the policy gets `INVALID_CREDENTIALS`, not a policy hint.
  - **Mobile**: the same rules live in the mobile domain layer for instant feedback. The server
    remains authoritative.
- **Rationale**: Zod is already a dependency (config). Storing the normalized email makes
  case-insensitive uniqueness a plain unique index (spec edge case on casing).
- **Alternatives considered**:
  - The PostgreSQL `citext` extension: an extra extension and migration for no gain over
    normalizing on write.
  - `class-validator` / `class-transformer`: two new dependencies when Zod is already used.

## R8. Request validation in NestJS

- **Decision**: A small `ZodValidationPipe` in `src/common/` parses request bodies with
  per-endpoint Zod schemas and maps failures to stable error codes. Swagger request and response
  shapes are documented with `@ApiProperty` on plain DTO classes that mirror the schemas.
- **Rationale**: This adds no dependency. Validation failures map directly to the code catalog
  (R9). Swagger output still comes from decorators (Constitution X).
- **Alternatives considered**: `nestjs-zod` (a new dependency); `class-validator` (see R7).

## R9. Error code catalog

- **Decision**: Add to `ErrorCode` in `src/common/error-codes.ts`:

  | Code | HTTP | When |
  | --- | --- | --- |
  | `VALIDATION_FAILED` | 400 | Body missing or not an object, or wrong field types |
  | `EMAIL_INVALID` | 400 | Register: email missing or malformed |
  | `PASSWORD_POLICY_VIOLATION` | 400 | Register: password fails FR-019 |
  | `EMAIL_ALREADY_REGISTERED` | 409 | Register: normalized email exists (including races, via the unique constraint) |
  | `INVALID_CREDENTIALS` | 401 | Login: unknown email or wrong password |
  | `TOO_MANY_SIGN_IN_ATTEMPTS` | 429 | Login: limit reached; `Retry-After` header set |
  | `INVALID_REFRESH_TOKEN` | 401 | Refresh: unknown, rotated, revoked, superseded or expired |
  | `UNAUTHENTICATED` | 401 | Protected route: missing, malformed, expired or revoked access token |

  The existing `NOT_FOUND` and `INTERNAL_ERROR` codes are unchanged. Messages are short English
  text; clients branch only on `code`.
- **Rationale**: Each spec scenario that needs client branching gets exactly one code. Revoked
  and expired are deliberately not distinguished on protected routes, so no session state leaks
  and the client follows one path: refresh once, otherwise go to Login.
- **Alternatives considered**: a separate `SESSION_REVOKED` code. Rejected because the client
  would react to it exactly as to `UNAUTHENTICATED`.

## R10. Authentication guard and the public allowlist

- **Decision**: A global `AccessTokenGuard`, registered as `APP_GUARD`, protects every route by
  default. A `@Public()` decorator exempts exactly four handlers: `GET /health`,
  `POST /auth/register`, `POST /auth/login` and `POST /auth/refresh`. An integration test
  enumerates the registered routes and asserts that the public set equals this allowlist.
- **Rationale**: Deny-by-default puts Constitution V and FR-009 in force for every future
  endpoint without per-controller effort. The enumeration test catches an accidental
  `@Public()`.
- **Alternatives considered**: per-controller `@UseGuards`. Rejected because it is easy to forget
  in later phases.

## R11. Authentication configuration (environment variables)

- **Decision**: Add the following to the backend Zod env schema and `TrueSeeBE/.env.example`, all
  optional with defaults:

  | Variable | Default | Range |
  | --- | --- | --- |
  | `AUTH_ACCESS_TTL_SECONDS` | 900 | 1–86400 |
  | `AUTH_REFRESH_TTL_SECONDS` | 604800 | 1–2592000 |
  | `AUTH_LOGIN_MAX_FAILURES` | 5 | 1–100 |
  | `AUTH_LOGIN_WINDOW_SECONDS` | 900 | 1–86400 |

  Because of R2, no signing secret is introduced.
- **Rationale**: The defaults implement the owner decisions. The 1-second minimum (owner
  decision 2026-11-23) lets integration tests use 1–2-second lifetimes and windows against the
  real database instead of manipulating clocks. The unit tests for exact window edges still use
  a fake clock. CI needs no new secrets (FR-016).
- **Alternatives considered**:
  - Keeping a 60-second minimum and testing expiry only with a fake clock. Rejected because it
    leaves no end-to-end expiry test.
  - Allowing short values only when `NODE_ENV=test`. Rejected because it adds a special case to
    the schema for no real safety gain: a developer could still set a short value in
    `development`, and nothing would break.

## R12. Mobile navigation: Expo Router

- **Decision**: Install `expo-router` ~58.0.32 with its required peers at the SDK 58 versions:

  | Package | Version |
  | --- | --- |
  | `react-native-screens` | ~4.30.1 |
  | `react-native-safe-area-context` | ~5.11.1 |
  | `expo-linking` | ~58.0.17 |
  | `expo-constants` | ~58.0.16 |

  The `package.json` entry point becomes `expo-router/entry`. Route files in `TrueSeeFE/app/` are
  thin: they only pick the screen and wire dependencies, and the screens live in
  `src/presentation/`.

  Route groups:
  - `app/(auth)/login.tsx` and `app/(auth)/register.tsx`;
  - `app/(app)/home.tsx`;
  - `app/_layout.tsx`, which restores the session, shows the in-app loading screen while
    restoring (R19) and redirects by auth state;
  - `app/index.tsx`, which redirects.
- **Rationale**: This was already chosen as D4 in Phase 1 `ARCHITECTURE.md`. FR-018 allows
  installing it now, because auth is its first multi-screen consumer.
- **Alternatives considered**: hand-rolled conditional rendering in `App.tsx`. Rejected because
  it contradicts D4 and would be thrown away in Phase 3.

## R13. Mobile client state: Zustand

- **Decision**: Install `zustand` 5.1.0. A single vanilla store created with
  `zustand/vanilla` in the application layer holds `{ status: 'restoring' | 'signedOut' |
  'signedIn', user? }`. Tokens are **not** kept in the store; they live only in SecureStore and in
  a module-private variable in memory inside the token store. Presentation reads the store with
  `useStore`.
- **Rationale**: This was already chosen as D3 in Phase 1. Keeping tokens out of the store means
  no token reaches React DevTools or render logs.
- **Alternatives considered**: React Context. Rejected because it contradicts D3.

## R14. Secure on-device storage: expo-secure-store

- **Decision**: Install `expo-secure-store` ~58.0.3. It stores one JSON value under the key
  `truesee.auth.session`, containing the access token, refresh token, both expiry times and the
  user's id and email. Options: `keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY`. Sign-out
  deletes the key.
- **Rationale**: FR-007 and Constitution V require OS secure storage. On Android this uses
  Keystore-backed encryption. The value is about 300 bytes, well below platform limits.
  - Caching the user lets a cold start show Home without a network call. Home then calls `me` to
    confirm the session (US4-2 and US4-3). If that call fails on the network, Home stays with the
    cached user and an offline note (US4-4, R15).
  - One key with one value means sign-out removes every auth artifact in a single call (FR-011).
- **Alternatives considered**: AsyncStorage or SQLite. Both are forbidden for tokens.

## R15. Client token refresh

- **Decision**: An `authorizedFetch` in infrastructure attaches the bearer token. On a 401
  `UNAUTHENTICATED` it calls `/auth/refresh` **once**, saves the rotated pair, and retries the
  original request once.
  - Concurrent 401s share one in-flight refresh promise (single-flight), so a rotated token is
    never sent twice.
  - If the refresh returns `INVALID_REFRESH_TOKEN`, the app clears local credentials and the
    store switches to `signedOut`, which returns the user to Login (US4-3; second-device edge
    case).
  - There is no timer-based refresh, because refreshing on demand is enough for this phase.
  - The request timeout stays 10 seconds, as in Phase 1.
  - A network failure or timeout (on the request or on the refresh) is returned to the caller as
    a `NETWORK` error and **never** signs the user out. Only a server rejection does (US4-4).
- **Rationale**: This is the minimum needed for SC-006, and single-flight prevents
  self-inflicted replay rejections.

## R16. Fate of the Phase 1 app shell

- **Decision**: Retire `AppShellScreen` and `App.tsx`; Expo Router replaces them as the entry
  point. **Keep** `domain/connectionState`, `application/checkBackendStatus` and
  `infrastructure/healthClient` with their tests. The Login screen shows a one-line backend
  status ("Server: connected / unreachable / unhealthy") using them.
- **Rationale**: The spec assumption says Phase 2 replaces the connection-only shell. Keeping the
  tested health pieces preserves the Phase 1 reachability check (useful on a physical demo
  device) at almost no cost.
- **Alternatives considered**:
  - Delete the health pieces too. Rejected because it loses a useful demo diagnostic.
  - Keep the shell as a separate route. Rejected because the spec rejects a permanent parallel
    demo shell.

## R17. Testing approach

- **Decision**:
  - **Backend unit tests**:
    - email normalization and the password policy;
    - token generation and hashing;
    - the session service (issue, supersede, rotate, replay, revoke) against a fake clock and an
      in-memory repository port;
    - the rate limiter (window edges, reset on success, `Retry-After`);
    - the guard;
    - `ZodValidationPipe` mapping;
    - redaction of the new keys.
  - **Backend integration tests** (Supertest against `truesee_test`, tables truncated per test,
    run in band): every endpoint gets success, validation failure, unauthenticated and, where
    applicable, rate-limit cases (FR-015). Also covered:
    - the duplicate-email race (two parallel registers lead to one row);
    - refresh rotation and replay;
    - the single-session supersede;
    - logout then `me` returning 401;
    - access expiry using a short TTL;
    - the allowlist enumeration;
    - "no plain-text password in the DB" (SC-007).
  - **Mobile tests** (Jest + RNTL):
    - domain validators;
    - the use cases (register, sign in, sign out, restore) with fake API and secure-store ports;
    - `authorizedFetch` (refresh once, single-flight; sign-out only on a server rejection,
      never on a network failure);
    - screens: Login and Register (error code → message, disabled submit while pending), and
      Home (shows id and email; offline note with Retry; Logout, including the blocked offline
      logout);
    - the router gate using `expo-router/testing-library` `renderRouter`:
      - the loading screen shows while restoring;
      - no session leads to Login;
      - a stored session leads to Home;
      - a revoked session leads to Login;
      - an unreachable server leads to Home with the offline note.
  - **Manual**: the quickstart scenarios on the physical Android device, recorded in the phase
    report (FR-015).
- **Rationale**: Covers Constitution VII and FR-015. The RNTL router tests are the "UI tests for
  critical flows (login)". As in Phase 1, Detox is not added.

## R18. Logging and privacy

- **Decision**:
  - Add `passwordHash` and `email` to `REDACT_KEYS`. Request bodies are not logged by
    `pino-http` by default; the redaction is defence in depth.
  - Auth events are logged with `userId` and the error code, never with email, password or
    tokens.
  - The `Authorization` header is already redacted.
- **Rationale**: Constitution V (logs never contain credentials) and VI (minimise personal data).

## R19. Start-up loading screen

- **Decision** (owner decision 2026-11-23, spec FR-012 and US4-1): the system splash hides
  automatically, as in Phase 1. While the auth store status is `restoring`, `app/_layout.tsx`
  renders `LoadingScreen` (the "TrueSee" name and an `ActivityIndicator`) instead of the route
  stack, so neither Login nor Home renders before the check finishes. `restoreSession` is capped
  at 3 seconds (R14).
- **Rationale**: this prevents the wrong screen from flashing, with no new native dependency and
  no extra splash configuration.
- **Alternatives considered**:
  - Holding the native splash with `expo-splash-screen`. Rejected because it is an extra native
    dependency.
  - Showing Login first and switching. Rejected because it flashes the wrong screen.

## R20. Strict request bodies

- **Decision**: every request Zod schema uses `.strict()`, so a body with unknown fields is
  rejected with `VALIDATION_FAILED`. This matches `additionalProperties: false` in
  contracts/auth.openapi.yaml.
- **Rationale**: the contract and the server stay in agreement, and later-phase fields (for
  example `username`) cannot be silently accepted early (FR-001, FR-018).
- **Alternatives considered**: Zod's default of silently dropping unknown fields. Rejected
  because it disagrees with the contract.

---

## Dependency justification (Constitution III)

All runtime dependencies below **require owner approval** before `/speckit-implement`.
Constitution III requires purpose, maintenance status, license, Expo compatibility and size
impact for each. All are MIT-licensed (checked with `npm view <pkg> license` on 2026-11-23),
which is compatible with the project. "Maintenance" gives the last npm publish date at the time
of checking.

| Project | Package | Version | Purpose | Maintenance | License | Expo compatibility | Size impact | Smaller alternative rejected |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TrueSeeBE | `argon2` | 0.45.2 (exact) | Password hashing (FR-003, R1) | Active, published 2026-11-03 | MIT | N/A (server); prebuilt binaries for Windows x64 and Linux x64 on Node 22 | Server only, 0.96 MB unpacked; nothing in the app bundle | `bcryptjs`: slow and blocks the event loop |
| TrueSeeFE | `expo-secure-store` | ~58.0.3 | OS secure token storage (FR-007, R14) | Expo first-party, released with SDK 58 | MIT | SDK 58 version from `bundledNativeModules.json`; native module, needs a dev-client rebuild | 0.23 MB unpacked; small native module (Keystore/Keychain wrapper) | None meets FR-007 |
| TrueSeeFE | `expo-router` | ~58.0.32 | Navigation, D4 (R12) | Expo first-party, released with SDK 58 | MIT | SDK 58 version; brings `@expo/metro-runtime` and `@expo/log-box` as its own dependencies | 3.95 MB unpacked (source plus types); only the used routes reach the bundle | Manual navigation contradicts D4 |
| TrueSeeFE | `react-native-screens` | ~4.30.1 | Required peer of Expo Router | Software Mansion, published 2026-11-20 | MIT | SDK 58 version; native module | Small native module | — |
| TrueSeeFE | `react-native-safe-area-context` | ~5.11.1 | Required peer of Expo Router | Published 2026-11-03 (Expo-recommended) | MIT | SDK 58 version; native module | Small | — |
| TrueSeeFE | `expo-linking` | ~58.0.17 | Required peer of Expo Router | Expo first-party, published 2026-11-12 | MIT | SDK 58 version | Small, JS only | — |
| TrueSeeFE | `expo-constants` | ~58.0.16 | Required peer of Expo Router | Expo first-party, published 2026-11-23 | MIT | SDK 58 version | Small | — |
| TrueSeeFE | `zustand` | 5.1.0 (exact) | Client auth state, D3 (R13) | Active, published 2026-11-06 | MIT | Pure JS; React 19 compatible (peer `react >= 18`); its optional peers (`immer`, `use-sync-external-store`) are not needed | 0.11 MB unpacked; the vanilla core is a few KB in the bundle | Context contradicts D3 |

Expo Router's optional peers (`react-native-reanimated`, `react-native-gesture-handler`,
`react-native-web`, `@expo/ui`, `expo-symbols` and others) are **not** installed. A native
splash-control package (`expo-splash-screen`) is **not** needed, because start-up uses an in-app
loading screen (spec clarification 2026-11-23, R19).

- Expo packages use the `~` ranges that `npx expo install` writes, so they stay aligned with SDK 58.
  The lockfile pins the exact versions.
- Adding native modules (`expo-secure-store`, `react-native-screens`) means the Android dev
  client **must be rebuilt** from `C:\work\TrueSeeFE`. The path-with-spaces workaround from
  Phase 1 still applies.
- No new dev dependencies are expected: Jest, RNTL and Supertest already exist.

### Explicitly not added

`expo-splash-screen`, `@nestjs/jwt`, `@nestjs/passport` / `passport-*`, `@nestjs/throttler`, `class-validator`,
`class-transformer`, `nestjs-zod`, Redis, AsyncStorage, React Navigation (direct), React Query,
and any profile, media or chat library (FR-018).
