# Feature Specification: Roadmap Phase 2 — Registration, Login, Logout

**Feature Branch**: `002-user-auth`

**Created**: 2026-11-23

**Status**: Draft

**Input**: User description: "conduct phase 2"

**Roadmap Phase**: 2 of 16 — Registration, Login, Logout (`prd.md` §13 "Phase 2", §14
"Phase 2"; `prd.md` FR-AUTH-01…03). Next phase (3 — Profile) MUST NOT start until this phase's
exit criteria are met and the owner confirms.

**Prerequisite**: Roadmap Phase 1 (Local Foundation) exit criteria are met. The owner initiated
this specification via `/speckit-specify`, which is treated as confirmation to begin Phase 2
planning.

## Clarifications

### Session 2026-11-23

- Q: Session model after register/login? → A: Access credential plus refresh credential; refresh
  is revoked on the server at logout.
- Q: Authenticated UI and logout in Phase 2? → A: Minimal authenticated home showing user id and
  email, with an on-screen Logout control (full Settings screen remains Phase 3).
- Q: Password policy? → A: Minimum 8 characters, and at least one letter and one number.
- Q: If the same account is signed in on more than one device, what should Logout on one
  device do to the others? → A: Only one active session is allowed; a new login (or register
  session) on another device invalidates the previous session.
- Q: After registration, must the user verify their email before they can sign in and use the
  app? → A: No email verification; after successful register or login the app navigates
  directly to the minimal authenticated home (main screen).
- Q: How long should access and refresh credentials stay valid before they expire? → A: Access
  15 minutes; refresh 7 days.
- Q: When the app uses a refresh credential to get a new access credential, should the refresh
  credential itself be replaced? → A: Yes — each successful refresh issues a new refresh
  credential and invalidates the old one.
- Q: When the app opens and nobody is signed in, which screen should appear first after splash?
  → A: Login first, with a link/button to Register.
- Q: If a user taps Logout while the phone is offline, what should happen to their session on
  the server? → A: Block logout while offline: if the server cannot be reached, the user stays
  signed in and sees "You must be online to log out".
- Q: Should the sign-in limit count failed attempts per email only, or also per device/network
  address? → A: Per email only (5 failures in a rolling 15 minutes locks that email).
- Q: When the app opens with a saved session but can't reach the server, what should the user
  see? → A: The authenticated home with the saved id and email, plus a small "Offline — can't
  reach server" note with Retry; the user stays signed in.
- Q: While the app checks for a saved session at start-up, what should the user see? → A: The
  system splash hides as usual, then a brief in-app loading screen (TrueSee name and a spinner)
  shows until the check finishes (at most 3 seconds); neither Login nor Home is shown before
  the check completes.

## User Scenarios & Testing *(mandatory)*

Phase 2 delivers the first end-user capability: creating an account, signing in, staying signed
in across app restarts, and signing out. Actors are the **mobile end user**, the **developer**
verifying protected APIs, and the **capstone evaluator**.

### User Story 1 - Register a new account (Priority: P1)

A new user opens the app, chooses to create an account, enters an email and password that meet
the rules, and receives confirmation that the account exists. They can then use those credentials
to sign in.

**Why this priority**: Without registration there is no identity for any later social or chat
feature. This is the first irreversible user-data capability.

**Independent Test**: With only the registration flow available, create an account with a new
email; confirm success; attempt the same email again and confirm a stable "already registered"
failure without revealing other account details beyond the duplicate-email condition.

**Acceptance Scenarios**:

1. **Given** the user is on the registration screen with a never-used valid email and a password
   that meets the password policy, **When** they submit registration, **Then** the account is
   created, a session is issued immediately (no email verification step), and the app navigates
   directly to the minimal authenticated home without a separate login step.
2. **Given** the email is missing or not a valid email format, **When** they submit, **Then**
   registration is rejected with a stable error code the app can branch on, and no account is
   created.
3. **Given** the password does not meet the password policy, **When** they submit, **Then**
   registration is rejected with a stable error code naming the policy failure class, and no
   account is created.
4. **Given** an account already exists for that email (compared without regard to letter case),
   **When** they submit registration again, **Then** the system rejects with a stable
   duplicate-email error code and does not overwrite the existing account.
5. **Given** a successful registration, **When** credentials are inspected on the server,
   **Then** the password is stored only as a one-way hash (never recoverable plain text).

---

### User Story 2 - Sign in and reach protected capabilities (Priority: P1)

A returning user enters email and password, receives an authenticated session, and can call a
protected "current user" capability. Wrong credentials fail clearly. Repeated failures are
limited.

**Why this priority**: Login is the daily path into the product; protected APIs are required by
Constitution V for every non-allowlisted endpoint.

**Independent Test**: Register once (or use a seeded account), sign in successfully and call the
authenticated "me" capability; sign in with a wrong password and confirm failure; exceed the
failed-attempt limit and confirm further attempts are blocked until the limit window resets.

**Acceptance Scenarios**:

1. **Given** a registered account and correct email/password, **When** the user signs in,
   **Then** they become authenticated, the app navigates directly to the minimal authenticated
   home, and it can obtain the current user's identity via the protected "me" capability.
2. **Given** wrong password or unknown email, **When** the user signs in, **Then** they see a
   failure that does not disclose which of email or password was wrong (same stable error code
   for both), and they remain unauthenticated.
3. **Given** the configured limit of failed sign-in attempts for that email has been reached
   within the limit window, **When** they try again with any password, **Then** the attempt is
   rejected with a stable rate-limit / locked error code until the window expires.
4. **Given** the user is not authenticated, **When** they call any non-allowlisted capability
   (including "me"), **Then** the system refuses with a stable unauthenticated error code.
5. **Given** a successful sign-in, **When** the app is force-closed and reopened, **Then** the
   user remains authenticated without re-entering the password (session restored from secure
   device storage).

---

### User Story 3 - Sign out and protect the next user on the device (Priority: P1)

An authenticated user signs out. Local authentication material is removed. Server-side refresh
authority for that session is revoked when refresh sessions are used. Another account on the
same device cannot see the previous account's local identity state.

**Why this priority**: Shared or borrowed devices are common in demos; logout is an exit
criterion in `prd.md` §13 Phase 2.

**Independent Test**: Sign in, confirm authenticated state, sign out, confirm protected calls
fail and the app shows an unauthenticated entry screen; sign in as a second account and confirm
no display of the first account's email/identity from leftover local session state.

**Acceptance Scenarios**:

1. **Given** an authenticated user on the minimal home screen with the server reachable,
   **When** they tap Logout, **Then** the server revokes the session, local access and refresh
   credentials are removed from the device, and the app returns to the Login screen (with a link
   to Register).
2. **Given** the user signs out, **When** a client later presents that refresh credential,
   **Then** the server rejects it.
3. **Given** user A signed out on a device, **When** user B signs in on the same device,
   **Then** no authenticated UI or local session artifact still presents user A's identity.
4. **Given** user A had only signed out (not deleted the account), **When** user A signs in
   again later, **Then** they can authenticate successfully with the same credentials.
5. **Given** user A is signed in on device 1, **When** the same account signs in successfully
   on device 2, **Then** device 1's refresh credential is rejected and device 1 must sign in
   again (single active session per account).
6. **Given** an authenticated user whose phone cannot reach the server, **When** they tap
   Logout, **Then** they stay signed in on the home screen and see "You must be online to log
   out".

---

### User Story 4 - Open the app into the right auth gate (Priority: P2)

On cold start, the app decides quickly whether to show registration/login or the authenticated
landing experience, based on whether a usable session exists.

**Why this priority**: Avoids flashing the wrong screens and matches `prd.md` §11 Phase 2
"Splash and app initialization".

**Independent Test**: Cold-start with no stored session → unauthenticated entry; cold-start after
successful login → authenticated landing without visiting login.

**Acceptance Scenarios**:

1. **Given** no stored session, **When** the app starts, **Then** after the system splash and a
   brief in-app loading screen (TrueSee name and spinner, at most 3 seconds) the user lands on
   the Login screen (with a link/button to Register), not on authenticated
   content.
2. **Given** a valid stored session, **When** the app starts, **Then** after splash/init the
   user lands on the minimal authenticated home (user id and email visible, Logout available)
   without re-entering a password.
3. **Given** stored credentials that the server rejects as expired or revoked, **When** the app
   starts or first calls a protected capability, **Then** the user is returned to the
   unauthenticated entry and prompted to sign in again.
4. **Given** a stored session and a server that cannot be reached (network failure or
   timeout), **When** the app starts, **Then** the user lands on the authenticated home with the
   saved id and email and a visible "Offline — can't reach server" note with a Retry control;
   the user is not signed out. Tapping Retry when the server is reachable confirms the session
   and removes the note (or returns to Login if the server rejects the session).

---

### Edge Cases

- Registration submitted twice quickly with the same new email (double-tap): at most one account
  is created; the second attempt receives either success equivalent to the first session or a
  duplicate-email error, never two accounts.
- Network unavailable during register/login: the user sees a clear recoverable failure; no
  partial authenticated state is kept.
- Network unavailable at app start with a stored session: only a server rejection
  (unauthenticated after one refresh attempt) signs the user out; a network failure or timeout
  never does (see US4 scenario 4).
- Password field empty vs whitespace-only: both rejected as policy/validation failures.
- Email with different casing than the original registration: treated as the same email for
  uniqueness and login.
- Access credential expires while the app is open: the client attempts session renewal when
  refresh is available; a successful renewal stores the new access and refresh credentials and
  discards the old refresh; if renewal fails, the user must sign in again; pending local work
  from later phases is out of scope here but MUST NOT be sent as another user.
- A stolen or replayed old refresh credential after rotation MUST be rejected; the server MUST
  not issue a new access credential for an already-replaced refresh.
- Logout while offline (server unreachable or request times out): logout is refused, local
  credentials are kept, the user stays on the authenticated home and sees "You must be online to
  log out" with the option to try again. If the server answers that the session is already
  invalid (unauthenticated), the app clears local credentials and returns to Login, because the
  session is already dead on the server.
- Second device signs in while the first is still open: the first device's next refresh or
  protected call fails as unauthenticated / session revoked; the user is returned to login.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST allow a user to register with email and password only in this
  phase (no username, avatar, or bio fields — those belong to Roadmap Phase 3).
- **FR-002**: Registration MUST reject invalid email format, passwords that fail the password
  policy, and emails that already belong to an account (case-insensitive), each with a stable
  machine-readable error code. The client MUST branch on codes, never on message text
  (`prd.md` FR-AUTH-01; Constitution V).
- **FR-003**: Passwords MUST be stored only as one-way hashes using Argon2 or bcrypt
  (Constitution V; `prd.md` FR-AUTH-01). Plain-text passwords MUST never be logged or returned
  in responses.
- **FR-004**: The system MUST allow sign-in with email and password and MUST use the same
  stable error code for unknown email and wrong password (`prd.md` FR-AUTH-02).
- **FR-005**: Sign-in MUST be rate-limited after repeated failures (Constitution V;
  `prd.md` FR-AUTH-02). The limit is counted per email only (no per-IP or per-device limit in
  this phase; owner decision 2026-11-23): at most 5 failed attempts per email in a rolling
  15-minute window, then further attempts for that email are rejected with a stable rate-limit
  error code until the window allows a new attempt.
- **FR-006**: After successful register or login, the system MUST issue a short-lived access
  credential (lifetime **15 minutes**) and a longer-lived refresh credential (lifetime **7
  days**) (owner decision 2026-11-23). The client MUST use the refresh credential to obtain a
  new access credential without re-entering the password while the refresh remains valid. Each
  successful refresh MUST issue a new refresh credential and invalidate the previous one
  (owner decision 2026-11-23). Logout MUST revoke the current refresh credential on the server.
  At most one active refresh session exists per account: a successful login or register that
  issues a new session MUST invalidate any previous refresh credential for that account so
  other devices are signed out.
- **FR-007**: Access and refresh credentials on the device MUST be stored only in OS secure
  storage (never in plain on-device databases, ordinary app preferences, or logs)
  (Constitution V; `prd.md` §13 Phase 2).
- **FR-008**: The system MUST expose an authenticated "current user" capability that returns at
  least a stable user id and email for the signed-in user (`prd.md` §10.1 Auth `me`).
- **FR-009**: Every API capability except the explicit allowlist (register, login, refresh, and
  the existing liveness check) MUST reject unauthenticated requests with a stable
  unauthenticated error code (Constitution V).
- **FR-010**: Logout MUST revoke the session on the server and then clear local auth
  credentials (`prd.md` FR-AUTH-03). If the server cannot be reached, logout MUST NOT complete:
  local credentials stay, and the app shows a "You must be online to log out" failure with retry
  (owner decision 2026-11-23).
- **FR-011**: After logout, local session identity for the signed-out account MUST NOT be
  shown to a subsequent account on the same device (`prd.md` FR-AUTH-03).
- **FR-012**: The mobile app MUST provide splash/init (the system splash followed by an in-app
  loading screen of at most 3 seconds while the saved session is checked), registration, login, and a minimal
  authenticated home that shows the signed-in user's id and email and offers Logout
  (`prd.md` §11.1 plus owner decision 2026-11-23). When unauthenticated after splash, the
  default screen MUST be Login, with a clear navigation control to Register (owner decision
  2026-11-23). Full account Settings remain Phase 3.
- **FR-013**: Password recovery / reset is OUT OF SCOPE for this phase (`prd.md` FR-AUTH-04).
- **FR-013a**: Email verification is OUT OF SCOPE for this phase. A successful register or login
  MUST navigate directly to the minimal authenticated home with no verify-email gate
  (owner decision 2026-11-23).
- **FR-014**: Profile fields (username, display name, avatar, bio) and profile screens are OUT
  OF SCOPE (`prd.md` FR-AUTH-05 / Phase 3).
- **FR-015**: Auth-related automated tests MUST cover success, validation failure,
  unauthenticated, and (where applicable) rate-limit cases for every Phase 2 backend endpoint;
  critical UI flows for login (and register) MUST be tested or manually verified and recorded
  in the phase report (Constitution VII).
- **FR-016**: CI from Phase 1 MUST continue to gate typecheck, lint, format, and tests for both
  projects on every push; new Phase 2 tests MUST be included.
- **FR-017**: Documentation (README and/or architecture notes) MUST describe how to register a
  first user locally and which environment values auth needs, with examples that contain no
  real secrets.
- **FR-018**: Phase 2 MUST NOT introduce endpoints, tables, screens, or dependencies that
  belong exclusively to Roadmap Phases 3–16 (follows, posts, chat, calls, deepfake, push, etc.)
  (Constitution I). Installing the already-chosen app-wide navigation and client state libraries
  is allowed when first required by multi-screen auth (recorded in Phase 1 architecture).
- **FR-019**: Password policy MUST be enforced on the server for registration: minimum 8
  characters, and at least one letter and one number (owner decision 2026-11-23).

### Key Entities

- **User account**: A person who can register and sign in. In Phase 2 the durable attributes are
  a stable id, email (unique, case-insensitive), password hash, and created-at time. No profile
  presentation fields yet.
- **Auth session**: Short-lived access credential (15 minutes) plus longer-lived refresh
  credential (7 days). Refresh mints a new access credential and a replacement refresh
  credential (old refresh invalidated). Only one active refresh session per account; logout or
  a new login/register replaces the previous session.
- **Failed sign-in record**: Tracking of failed attempts per email used to enforce the
  5-failures / 15-minute window.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new user can complete registration and reach an authenticated state in under 2
  minutes on a prepared local demo (app installed, backend running).
- **SC-002**: A returning user can sign in and successfully call a protected "who am I"
  capability in under 1 minute.
- **SC-003**: With wrong credentials, 100% of attempts in a test script of at least 10 tries
  fail closed (no session issued) and use the same stable error code for unknown email and wrong
  password.
- **SC-004**: After the failed-attempt limit is exceeded, further sign-in attempts for that
  email are rejected until the window resets (demonstrable in a scripted test).
- **SC-005**: After logout, 100% of protected "me" calls in a test script fail as
  unauthenticated, and a second account on the same device never displays the first account's
  email from leftover session state. When the same account signs in on a second device, the
  first device's session fails closed without a password prompt until the user signs in again.
- **SC-006**: Force-closing and reopening the app within an active session (refresh still valid
  within 7 days) keeps the user signed in without re-entering the password. After the access
  credential’s 15-minute life ends, a protected call still succeeds once the client renews via
  refresh (without a password prompt).
- **SC-007**: Server-side inspection (or an approved test harness) confirms passwords are not
  stored as plain text for every registered account in the test set.
- **SC-008**: Unauthenticated calls to every non-allowlisted Phase 2 capability return the
  unauthenticated failure in automated tests (100% of those cases).
- **SC-009**: Phase acceptance remains Android 8.0+ (API 26+), consistent with Phase 1; iOS is
  not a Phase 2 acceptance gate.

## Assumptions

- Phase 1 foundation (local backend, database, mobile shell, CI, docs) remains the base; Phase 2
  replaces the unauthenticated connection-only shell with auth flows rather than maintaining a
  permanent parallel demo shell.
- Email is the sole login identifier in Phase 2; username comes in Phase 3.
- Email uniqueness and login matching are case-insensitive; stored emails may be normalized to a
  canonical form.
- Transport stays HTTP on local developer machines (as in Phase 1); HTTPS is required only for
  deployed environments (Constitution V).
- Password recovery is deferred indefinitely until the owner requests a dedicated phase
  (`prd.md` FR-AUTH-04).
- Android remains the sole acceptance platform for this phase; iOS build may exist but is not
  scored (carry-over from Phase 1).
- The app-wide navigation and client state choices already recorded in architecture (Expo Router
  and Zustand) may be introduced when multi-screen auth requires them; they are not optional
  alternate stacks.
- Pending offline queues for posts/messages do not exist yet; logout account-isolation rules for
  queues will be extended when those phases arrive, but Phase 2 still clears auth credentials and
  hides prior identity.
- Sign-in rate limit is 5 failed attempts per email per rolling 15-minute window (owner
  decision 2026-11-23).
- Access credential lifetime is 15 minutes; refresh credential lifetime is 7 days
  (owner decision 2026-11-23).
- Unauthenticated entry after splash defaults to the Login screen with navigation to Register
  (owner decision 2026-11-23).

## Out of Scope (explicit)

- Password reset / forgot-password (`prd.md` FR-AUTH-04)
- Email verification / confirm-email flows
- Profile read/edit, username, display name, avatar, bio (Phase 3)
- Follows, posts, media, chat, notifications, calls, deepfake (Phases 4–16)
- OAuth / social login / magic links
- Web client or admin console
- End-to-end encryption
- Changing the Phase 1 liveness endpoint contract

## Dependencies

- Constitution v1.0.1 (especially Principles I, II, III, V, VII, IX, XI)
- `prd.md` FR-AUTH-01, FR-AUTH-02, FR-AUTH-03; §10.1 Auth endpoints; §11.1 Phase 2 screens;
  §13–14 Phase 2 exit criteria
- Completed Roadmap Phase 1 deliverables (`specs/001-local-foundation/`)
