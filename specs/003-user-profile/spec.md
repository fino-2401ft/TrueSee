# Feature Specification: Roadmap Phase 3 — User Profile

**Feature Branch**: `003-user-profile`

**Created**: 2026-11-29

**Status**: Draft

**Input**: User description: "read prd and do phase 3 /speckit-specify"

**Roadmap Phase**: 3 of 16 — Profile (`prd.md` §13 "Phase 3", §14 "Phase 3";
`prd.md` FR-AUTH-05). Next phase (4 — Follow) MUST NOT start until this phase's exit criteria
are met and the owner confirms.

**Prerequisite**: Roadmap Phase 2 (Registration, Login, Logout) exit criteria are met. The
owner initiated this specification via `/speckit-specify`, which is treated as confirmation to
begin Phase 3 planning.

## Clarifications

### Session 2026-11-29

- Q: After sign-in, must the user finish username + display name before using the rest of the
  app, or may they skip? → A: Blocking gate — after sign-in, user must save username + display
  name before Home/Settings (or other authenticated screens) are usable.
- Q: On the blocking profile-completion screen, can the user sign out, or must they finish
  first? → A: Logout is available on the blocking completion screen (Phase 2 logout rules
  still apply).
- Q: How should avatar be handled in Phase 3 before the general Uploads phase? → A: No URL
  text field in the UI. User browses an image on the device and uploads it to Cloudinary via
  short-lived signed parameters; the stored profile field is the resulting Cloudinary URL.
  (Owner decision 2026-11-29 — pulls a minimal avatar-only upload path into Phase 3; post
  media remains Phase 6+.)

## User Scenarios & Testing *(mandatory)*

Phase 3 turns a signed-in account into a presentable identity: username, display name, avatar,
and bio that the owner can view and edit, and that any other signed-in user can read. Actors
are the **mobile end user**, a **second signed-in user** verifying visible fields, the
**developer** verifying protected profile capabilities, and the **capstone evaluator**.

### User Story 1 - View and edit my profile (Priority: P1)

A signed-in user opens their profile, sees their identity fields, edits display name, bio,
and username within the rules, optionally picks an avatar image from the device (uploaded to
cloud media — no URL typing), saves, and immediately sees the updated values. Invalid or
conflicting values are rejected with clear, stable errors.

**Why this priority**: Without a durable, editable self-profile there is no identity for
follow, posts, or search in later phases. This is the core Phase 3 deliverable
(`prd.md` FR-AUTH-05; §13 Phase 3).

**Independent Test**: Sign in as a user from Phase 2; open My Profile; set a unique username
and display name; save; reopen the screen (and force-close/reopen the app) and confirm the
same values; attempt a duplicate username and confirm rejection without overwriting.

**Acceptance Scenarios**:

1. **Given** a signed-in user with no username yet (typical Phase 2 account), **When** session
   restore or post-login navigation runs, **Then** they are taken to a blocking profile
   completion screen (My Profile in incomplete mode) and cannot open Home, Account Settings, or
   other authenticated screens until username and display name are saved successfully.
2. **Given** they are on that blocking completion screen, **When** they view it, **Then** they
   see editable fields for username, display name, and bio, an avatar image picker (no URL text
   field), plus their account id and created-at date as read-only identity context.
3. **Given** valid unique username, non-empty display name, optional bio, and optional avatar
   image (or none), **When** they save, **Then** the profile persists, the gate lifts, and they
   can reach Home / Settings; My Profile shows the new values (including the uploaded avatar
   when one was chosen) without requiring re-login.
4. **Given** a username already taken by another account (compared without regard to letter
   case), **When** they save, **Then** the update is rejected with a stable duplicate-username
   error code, existing profile data is unchanged, and the gate remains in place.
5. **Given** username missing, empty, or outside the username format rules, **When** they
   save, **Then** the update is rejected with a stable validation error code, nothing is
   saved, and the gate remains in place.
6. **Given** display name missing or empty/whitespace-only, **When** they save, **Then** the
   update is rejected with a stable validation error code and the gate remains in place.
7. **Given** a successful first save that completed the gate, **When** they force-close and
   reopen the app while still signed in, **Then** they reach the normal authenticated shell
   (not the gate), and My Profile shows the saved username, display name, avatar, and bio.
8. **Given** a user who already completed username and display name, **When** they open My
   Profile again later, **Then** editing remains available and is not a blocking gate.
9. **Given** the user is on the blocking completion screen and is online, **When** they choose
   Logout, **Then** the session is revoked, local credentials are cleared, and the app returns
   to Login without requiring profile completion (Phase 2 offline-logout block still applies).

---

### User Story 2 - Another signed-in user can read my public profile fields (Priority: P1)

User A has a completed profile. User B, signed in on another account, can retrieve User A's
profile and always sees username, display name, avatar, and bio. There is no account-level
privacy switch that hides those fields.

**Why this priority**: Exit criteria require that others still see username, name, avatar, and
bio (`prd.md` §13 Phase 3). Later follow and search depend on these fields being readable after
sign-in.

**Independent Test**: With two accounts, complete User A's profile; as User B call the
authenticated "get user by id" capability for A; confirm the four fields are present and that
no account-level privacy field appears in the result.

**Acceptance Scenarios**:

1. **Given** User A has username, display name, optional avatar, and optional bio saved,
   **When** signed-in User B requests User A's profile by id, **Then** the response includes
   those four presentation fields (avatar/bio may be empty) and never includes password or
   session secrets.
2. **Given** any signed-in viewer, **When** they read another user's profile, **Then** there
   is no account-level privacy setting that can hide username, display name, avatar, or bio
   (`prd.md` FR-AUTH-05; Constitution VI).
3. **Given** an unauthenticated client, **When** they request any user profile, **Then** the
   request is rejected with a stable unauthenticated error code (Constitution V).
4. **Given** a request for a user id that does not exist, **When** a signed-in user requests
   that profile, **Then** the system returns a stable not-found error without leaking whether
   related resources exist beyond that user.

---

### User Story 3 - Account settings with logout (Priority: P2)

A signed-in user opens Account Settings from the authenticated experience, can sign out from
there (subject to Phase 2 online-logout rules), and after logout returns to the unauthenticated
entry flow. Logout is no longer solely a control on the Phase 2 minimal home.

**Why this priority**: `prd.md` §11.1 Phase 3 requires an Account Settings screen that includes
logout; Phase 2 deferred the full Settings surface to this phase.

**Independent Test**: From the signed-in shell, open Account Settings, log out while online,
confirm return to Login and that protected profile calls fail as unauthenticated.

**Acceptance Scenarios**:

1. **Given** a signed-in user who has completed the profile gate, **When** they open Account
   Settings, **Then** they see at least a Logout control and can navigate back to My Profile /
   the authenticated shell.
2. **Given** a signed-in user who has **not** completed username + display name, **When** they
   try to open Account Settings (or Home), **Then** they remain on the blocking profile
   completion screen and cannot reach Settings until the gate is satisfied; Logout remains
   available on that completion screen (owner decision 2026-11-29).
3. **Given** the user is online with a valid session and has passed the gate, **When** they
   confirm Logout from Settings, **Then** the session is revoked on the server, local
   credentials are cleared, and the app returns to Login (Phase 2 logout rules unchanged:
   offline logout remains blocked with "You must be online to log out").
4. **Given** logout completed (from Settings or from the blocking completion screen), **When**
   any profile read or update is attempted with the old credentials, **Then** it fails as
   unauthenticated.

---

### User Story 4 - Update only my own profile (Priority: P2)

A signed-in user can change only their own profile. Attempts to alter another user's profile
fail. Profile update never accepts or stores an account-level post-privacy field.

**Why this priority**: Ownership and the "no User.privacy" rule are hard gates for later
visibility work (`prd.md` §10.1; Constitution VI).

**Independent Test**: As User A, update own profile successfully; attempt to update User B's
profile through any available update path and confirm rejection; confirm the User record has no
account-level privacy attribute used for post visibility.

**Acceptance Scenarios**:

1. **Given** User A is signed in, **When** they submit a profile update for themselves,
   **Then** only their profile fields change.
2. **Given** User A is signed in, **When** they attempt to change another user's profile,
   **Then** the system rejects the attempt with a stable unauthorized or not-allowed error and
   the other profile is unchanged.
3. **Given** any profile update payload, **When** it includes an account-level privacy /
   post-visibility field, **Then** that field is ignored or rejected and MUST NOT be persisted
   on the user (`prd.md` §14 Phase 3; Constitution VI).

---

### Edge Cases

- Username differing only by letter case from an existing username: treated as a duplicate.
- Username with leading/trailing spaces: rejected or normalized consistently; saved value MUST
  not retain accidental surrounding whitespace.
- Bio at maximum allowed length: accepted; bio over the limit: rejected with a stable
  validation error.
- Empty bio or empty avatar: allowed (nullable); clearing a previously set bio or avatar
  succeeds and later readers see empty/absent values (clearing avatar shows the generic
  placeholder again).
- Avatar pick cancelled: profile save may proceed without changing avatar.
- Avatar upload fails (network, rejected file type/size, signature expired): user sees a
  stable error; previous avatar (if any) remains; gate still requires only username + display
  name.
- Client attempts to set avatar to a non-Cloudinary or wrong-folder URL: server rejects with a
  stable validation error.
- No URL text field is shown for avatar anywhere in the Phase 3 UI.
- Display name with only whitespace: rejected as empty.
- Concurrent edits from two devices of the same account: last successful write wins; both
  clients eventually show server state after refresh.
- Requesting own profile by id vs "me" edit path: both reflect the same stored fields after
  save.
- Inactive or missing user id: not-found for readers; no partial profile leak.
- Signed-in user with session that expires mid-edit: update fails as unauthenticated / session
  renew path from Phase 2 applies; unsaved local form values may remain on screen until the
  user signs in again or discards them.
- Signed-in user without username or display name tries to open Home or Settings: blocked;
  completion screen stays until a successful save of both required fields.
- After first successful gate save, subsequent app launches skip the gate and open the normal
  authenticated shell.
- Logout from the blocking completion screen while offline: refused; user stays on the
  completion screen with "You must be online to log out".

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST allow a signed-in user to view their own profile, including
  stable user id, username (when set), display name, avatar, bio, and account creation date
  (`prd.md` FR-AUTH-05).
- **FR-002**: The system MUST allow a signed-in user to update only their own profile fields:
  username, display name, avatar, and bio. Email and password changes are OUT OF SCOPE for this
  phase. Profile update MUST NOT accept or persist account-level post privacy / visibility
  (`prd.md` §10.1 Users; §14 Phase 3).
- **FR-003**: Username MUST be unique across accounts (case-insensitive). Format MUST be 3–30
  characters, using only letters, digits, and underscore. Username is required to complete a
  save of the profile in this phase. Users MAY change username later if the new value remains
  unique and valid.
- **FR-004**: Display name MUST be required for a successful profile save: 1–50 characters after
  trimming leading/trailing whitespace.
- **FR-005**: Bio MUST be optional (nullable). When provided, length MUST be at most 160
  characters after trim; empty string is stored as empty/absent bio.
- **FR-006**: Avatar MUST be optional (nullable) and MUST NOT block the profile gate. The UI
  MUST NOT show a URL text field for avatar. The user MAY browse an image on the device,
  upload it using short-lived server-signed cloud parameters (secrets stay on the server only),
  and have the resulting hosted image URL stored as `avatarUrl`; they MAY also clear an
  existing avatar. The server MUST reject avatar URLs that are not from the configured cloud
  media host/folder for this app. Image type and size MUST be validated on client and server
  (owner decision 2026-11-29).
- **FR-007**: Any signed-in user MUST be able to read another user's username, display name,
  avatar, and bio by user id. Those four fields MUST remain readable after authentication with
  no account-level privacy control that hides them (`prd.md` FR-AUTH-05; Constitution VI).
- **FR-008**: Unauthenticated requests to view or update profiles MUST be rejected with a
  stable unauthenticated error code (Constitution V).
- **FR-009**: The User model / stored account MUST NOT include an account-level privacy field
  used to decide who can see posts. Post visibility remains a later, per-post concern
  (`prd.md` §13 Phase 3; Constitution VI).
- **FR-010**: Profile read and update failures MUST use stable machine-readable error codes
  (e.g., duplicate username, validation, unauthenticated, not found, unauthorized). The client
  MUST branch on codes, never on message text (Constitution V).
- **FR-011**: The mobile app MUST provide: (1) My Profile — view and edit personal information;
  (2) Account Settings — including Logout, reusing Phase 2 online-logout behavior
  (`prd.md` §11.1 Phase 3). English UI copy only (Constitution X).
- **FR-011a**: After register, login, or session restore, if the signed-in account does not yet
  have both a valid username and a non-empty display name, the app MUST show a blocking profile
  completion experience and MUST NOT allow navigation to Home, Account Settings, or other
  authenticated screens until those two fields are saved successfully (owner decision
  2026-11-29). Later edits to an already-complete profile MUST NOT re-engage the gate.
- **FR-011b**: The blocking profile completion screen MUST offer Logout that obeys the same
  Phase 2 rules (online revoke + clear local credentials; offline blocked with "You must be
  online to log out") so the user is never stuck without an escape (owner decision
  2026-11-29).
- **FR-012**: Once the profile gate is satisfied, the authenticated shell from Phase 2 MUST
  gain navigation to My Profile and Account Settings. For completed profiles, Logout is
  available from Account Settings; a redundant logout control on the minimal home is optional
  but MUST obey the same rules.
- **FR-013**: Dedicated "other user profile" UI with follow button, follower/following counts,
  and user search screens are OUT OF SCOPE (Phases 4 and 9). Other-user field visibility for
  this phase is satisfied by the authenticated profile-by-id capability (and automated tests /
  demo scripts).
- **FR-014**: Profile list of posts, follow actions, post/chat media upload, chat,
  notifications, calls, and deepfake are OUT OF SCOPE. Avatar-only signed upload is in scope
  for this phase by owner decision (2026-11-29); general post media Uploads remain Phase 6+.
- **FR-015**: Backend profile capabilities for this phase MUST have automated tests covering
  success, validation failure, unauthenticated, unauthorized (update someone else), duplicate
  username, and not-found cases (Constitution VII).
- **FR-016**: Critical UI flows for opening My Profile, saving valid changes, and logging out
  from Settings MUST be tested or manually verified and recorded in the phase report
  (Constitution VII).
- **FR-017**: CI from earlier phases MUST continue to gate typecheck, lint, format, and tests
  on every push; new Phase 3 tests MUST be included.
- **FR-018**: Documentation (README and/or architecture notes) MUST describe how to view/edit
  a profile locally, how to configure cloud media for avatar upload (via `.env.example` only),
  and that the mobile bundle contains no cloud secrets, with examples that contain no real
  secrets.
- **FR-019**: Phase 3 MUST NOT introduce follows, posts, feed, chat, calls, deepfake, push, or
  post-media upload flows (Constitution I). A minimal authenticated upload-signature (and
  optional complete) path limited to **avatar images** is allowed in this phase by owner
  decision 2026-11-29; it MUST NOT accept video or post media.
- **FR-020**: After a successful profile update, subsequent reads (own profile and other-user
  profile-by-id) MUST return the updated fields; clients SHOULD refresh displayed profile data
  after save without requiring app reinstall.
- **FR-021**: Avatar image constraints for this phase: JPEG or PNG only; maximum file size
  5 MiB; client rejects before upload; server signature purpose is avatar-only and MUST NOT be
  reused for later post video rules.

### Key Entities

- **User profile (presentation)**: The public-facing slice of an account: stable id, unique
  username, display name, optional avatar URL (hosted cloud media), optional bio, and account
  creation time. Email and password hash remain account credentials from Phase 2 and are not
  part of the other-user-visible profile.
- **Profile update**: An authenticated self-service change to username, display name, avatar,
  and/or bio. Never carries account-level post privacy.
- **Avatar upload**: Device image pick → short-lived signed upload parameters from the server →
  direct upload to cloud media → persist returned hosted URL on the user. No URL typing in UI.
- **Account settings**: The in-app surface for account-level actions available in this phase,
  minimally Logout (Phase 2 session rules).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A newly signed-in user without username/display name is blocked from Home/Settings
  until they save both; they can complete that first save and then reach the authenticated
  shell in under 2 minutes on a prepared local demo.
- **SC-002**: After a successful save, 100% of subsequent own-profile reads in a test script of
  at least 10 trials return the saved username, display name, avatar, and bio.
- **SC-003**: With two accounts, 100% of authenticated other-user profile reads in a test
  script return the target's username, display name, avatar, and bio, and never return password
  material or an account-level privacy field.
- **SC-004**: Duplicate-username save attempts (including case-only variants) fail closed in
  100% of scripted trials and leave the previous profile unchanged.
- **SC-005**: Unauthenticated profile reads and updates fail closed in 100% of automated cases
  for Phase 3 profile capabilities.
- **SC-006**: Attempts by User A to update User B's profile fail closed in 100% of automated
  cases; B's stored fields remain unchanged.
- **SC-007**: From Account Settings, an online user can complete logout and reach Login in under
  1 minute; afterward, protected profile calls fail as unauthenticated (Phase 2 offline-logout
  block still holds).
- **SC-008**: Server-side (or approved harness) inspection of the user store confirms no
  account-level privacy attribute exists for deciding post visibility.
- **SC-009**: Phase acceptance remains Android 8.0+ (API 26+), consistent with prior phases;
  iOS is not a Phase 3 acceptance gate.
- **SC-010**: On a prepared local demo with cloud media configured, a user can pick a JPEG/PNG
  under 5 MiB, complete upload, save the profile, and see that avatar on My Profile (and on an
  other-user profile read) without typing any URL; the mobile app package contains no cloud
  API secret.

## Assumptions

- Phase 2 auth (register, login, refresh, logout, secure credential storage, single active
  session, rate limits) remains unchanged except that Settings becomes the Phase 3 home for
  Logout UI.
- Existing Phase 2 accounts may have null username / display name / avatar / bio until the first
  successful gate save; those users hit the blocking completion screen on every launch until
  username and display name are set (owner decision 2026-11-29).
- Username uniqueness and comparison are case-insensitive; stored usernames MAY be normalized
  to a canonical casing (e.g., lowercase) as long as display rules stay consistent.
- Avatar in Phase 3 uses device browse + Cloudinary signed upload (owner decision 2026-11-29).
  Empty avatar shows a generic placeholder. Post/chat media upload remains Phase 6+.
- Profile PATCH is partial: omitted fields stay unchanged; clearing avatar uses an explicit
  null/clear signal. Gate completion still requires username + display name present after save.
- Own email remains visible on the Phase 2 Home (and MAY appear on Settings); it is not part of
  the other-user profile payload. Incomplete profiles (logged out before gate save) return null
  username/displayName/avatar/bio on get-by-id.
- Bio max length 160 and display name max 50 are product defaults chosen for mobile readability;
  they are not prescribed by the PRD text but are fixed for this phase.
- "Other user profile" demonstration for exit criteria may use API/tests plus optional deep
  link or id-based debug navigation; the polished other-profile screen with follow controls
  remains Phase 4.
- List of posts on a profile, follower counts, and search are out of scope and MUST NOT appear
  as half-built UI.
- Android remains the sole acceptance platform for this phase.
- English-only UI and documentation continue.
- Transport stays HTTP on local developer machines; HTTPS for deployed environments
  (Constitution V).

## Out of Scope (explicit)

- Follow / unfollow, follower & following lists and counts (Phase 4)
- Other-user profile screen with follow button (Phases 4 / 9)
- User search (Phase 9)
- Posts, feed, per-post visibility, profile post lists (Phases 5–8)
- Post/chat media upload and video duration rules (Phase 6+); avatar-only signed upload is in
  Phase 3 by owner decision
- Email or password change; password reset (FR-AUTH-04)
- Typing or pasting an arbitrary avatar URL in the UI
- Account deletion / deactivate (`isActive` workflows) beyond leaving the field untouched if
  already present from earlier schema work
- Chat, notifications, calls, deepfake (Phases 10–16)
- Web client or admin console
- Account-level privacy / `User.privacy` of any kind

## Dependencies

- Constitution v1.0.1 (especially Principles I, II, V, VI, VII, X, XI)
- `prd.md` FR-AUTH-05; §8.1 User entity fields; §10.1 Users endpoints; §11.1 Phase 3 screens;
  §13–14 Phase 3 exit criteria; privacy rules stating username/display name/avatar/bio stay
  visible
- Completed Roadmap Phase 2 deliverables (`specs/002-user-auth/`)
- Completed Roadmap Phase 1 deliverables (`specs/001-local-foundation/`)
