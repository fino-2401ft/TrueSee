# Research: Roadmap Phase 3 — User Profile

**Feature**: `specs/003-user-profile` | **Date**: 2026-11-29 | **Plan**: [plan.md](./plan.md)

Every Technical Context unknown is resolved below as **Decision / Rationale / Alternatives**.

---

## R1. Profile fields on `User` and uniqueness

- **Decision**: Add nullable-then-required-by-app-gate fields on the existing `User` row:
  - `username` text, **unique**, nullable in DB until first gate save; stored normalized
    (trimmed, lowercased); format `^[a-z0-9_]{3,30}$` after normalize.
  - `displayName` text, nullable until gate save; 1–50 chars after trim; stored as trimmed
    display string (preserve internal casing).
  - `avatarUrl` text, nullable; Cloudinary HTTPS URL only (R5).
  - `bio` text, nullable; ≤ 160 chars after trim.
  - No `privacy` / visibility column.
- **Rationale**: Matches `prd.md` §8.1 and FR-003–FR-006. DB nullability lets Phase 2 accounts
  exist until the blocking gate (FR-011a). Unique index enforces username races (`P2002` →
  `USERNAME_TAKEN`).
- **Alternatives considered**:
  - Separate `Profile` table. Rejected: YAGNI; one-to-one with User adds joins for every `me`.
  - Require username at register. Rejected: Phase 2 already shipped without it; gate is Phase 3.

## R2. Blocking profile gate

- **Decision**: Client-side gate after restore / register / login: if `!username || !displayName`,
  navigate only to `/profile-complete` (Logout allowed). Server does **not** reject other
  authenticated APIs solely for incomplete profile in Phase 3 (uploads/signature and PATCH me
  remain available so the gate can complete). Home/Settings routes are not mounted for
  incomplete users.
- **Rationale**: Owner chose blocking UX (clarify). Enforcing only on the client keeps Phase 2
  `me`/logout usable and avoids breaking API scripts mid-migration. Gate re-check uses profile
  fields from `me` / session user payload.
- **Alternatives considered**:
  - Server middleware blocking all routes until complete. Rejected: would block signature and
    PATCH needed to finish the gate, and complicate logout.
  - Soft prompt only. Rejected by owner (chose Option A).

## R3. `GET /auth/me` and auth user payload

- **Decision**: Extend the authenticated user object returned by `me`, `register`, and `login`
  to include `username`, `displayName`, `avatarUrl`, `bio`, `createdAt` (plus existing `id`,
  `email`). Do not return `passwordHash`.
- **Rationale**: Gate and Profile screens need one round-trip; avoids inventing a separate
  “own profile” GET when `GET /users/:id` with self id already works but `me` is the natural
  cold-start source (ARCHITECTURE Phase 2).
- **Alternatives considered**: Own-profile-only via `GET /users/me`. Rejected as duplicate of
  `GET /users/:id` + richer `me`.

## R4. PATCH semantics

- **Decision**: `PATCH /api/v1/users/me` is **partial**. Omitted fields unchanged. Explicit
  `avatarUrl: null` clears avatar. `username` / `displayName` when present must pass validation;
  after any successful PATCH that leaves either null, the client keeps the gate (server allows
  the write only if both end non-null **or** the request is clearing optional fields while both
  required fields already set). Simpler rule implemented:
  - First completion: body MUST include valid `username` and `displayName` when either is still
    null on the row.
  - Later: any subset; cannot set `username` or `displayName` back to empty.
- **Rationale**: Matches Assumptions default when clarify ended early; supports avatar-only
  updates without resending bio.
- **Alternatives considered**: Full replace PUT. Rejected: worse for avatar-only updates.

## R5. Avatar upload flow (Cloudinary signed)

- **Decision**:
  1. Client picks image (`expo-image-picker`, library, images only).
  2. `POST /api/v1/uploads/signature` with `{ "purpose": "avatar" }` (authenticated) returns
     `cloudName`, `apiKey`, `timestamp`, `signature`, `folder`, `publicId` (or params map),
     and `uploadUrl`.
  3. Client multipart-uploads directly to Cloudinary; never receives `api_secret`.
  4. Client `PATCH /users/me` with `avatarUrl` = returned `secure_url`.
  5. Server allowlists `avatarUrl` against
     `https://res.cloudinary.com/{CLOUDINARY_CLOUD_NAME}/image/upload/` and folder prefix
     `truesee/avatars/{userId}/` (or equivalent public_id prefix).
- **Folder**: `truesee/avatars/{userId}` so one user cannot point at another’s object casually.
- **Constraints**: JPEG/PNG; max 5 MiB; `resource_type=image`; eager format optional later.
- **Rationale**: Constitution V requires signed uploads and no secrets in the bundle. Owner
  forbade URL text fields. Direct-to-Cloudinary avoids buffering images in Nest.
- **Alternatives considered**:
  - Server-proxied upload. Rejected: memory/size risk; Constitution prefers signed client upload.
  - `uploads/complete` mandatory. Deferred: allowlist on PATCH is enough for Phase 3; Phase 6
    may add complete for video duration metadata.
  - Unsigned upload preset. Rejected: weaker; secrets discipline prefers signed params.

## R6. Uploads module scope

- **Decision**: Introduce `UploadsModule` now with **only** `purpose: "avatar"`. Unknown or
  post/video purposes return `VALIDATION_FAILED` / `UPLOAD_PURPOSE_UNSUPPORTED`. Phase 6 adds
  purposes without a second signing stack.
- **Rationale**: Owner pull-forward + YAGNI for post media; single module satisfies Constitution
  II modularity.
- **Alternatives considered**: Inline signing inside UsersService. Rejected: Phase 6 would
  duplicate or yank code across modules.

## R7. Image picker library

- **Decision**: `expo-image-picker` ~58.0.10 (Expo SDK 58 aligned). Request media library
  permission; `mediaTypes: images`; no camera requirement in Phase 3 (browse/gallery).
- **Rationale**: First-party Expo module; matches dependency discipline; rebuild required once.
- **Alternatives considered**:
  - `expo-image-manipulator` for crop. Deferred: optional polish; not required by exit criteria.
  - `react-native-image-picker`. Rejected: worse Expo compatibility story.

## R8. Error codes

- **Decision**: Add stable codes (extend Phase 2 catalog):
  - `USERNAME_INVALID`, `USERNAME_TAKEN`, `DISPLAY_NAME_INVALID`, `BIO_INVALID`,
    `AVATAR_URL_INVALID`, `UPLOAD_PURPOSE_UNSUPPORTED`, `UPLOAD_CONFIG_MISSING`,
    `FORBIDDEN` (or reuse a single `UNAUTHORIZED` for cross-user PATCH — prefer `FORBIDDEN`
    for authenticated-but-not-allowed).
  - Keep `UNAUTHENTICATED`, `VALIDATION_FAILED`, `NOT_FOUND`.
- **Rationale**: Constitution V; client branches on codes (FR-010).
- **Alternatives considered**: Reuse generic `VALIDATION_FAILED` only. Rejected: weak UX for
  duplicate username vs format errors.

## R9. Other-user profile UI

- **Decision**: No dedicated other-user screen in Phase 3. SC-003 satisfied by API integration
  tests (and optional Swagger demo). Phase 4 adds follow UI.
- **Rationale**: Spec FR-013 / PRD §11.1.
- **Alternatives considered**: Minimal read-only other profile route. Rejected as half-built
  Phase 4 UI (Constitution I).

## R10. Cloudinary configuration and CI

- **Decision**: Env (server only): `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
  `CLOUDINARY_API_SECRET`. Validated by Zod at startup **when any is set**; if all absent in
  `test`/`development`, signature endpoint returns `UPLOAD_CONFIG_MISSING` (503 or 503-like
  AppError) so text-only profile tests still run. Device SC-010 requires real credentials in
  local `.env` (never committed).
- **Rationale**: Capstone demos need a real cloud; CI should not depend on a shared Cloudinary
  account.
- **Alternatives considered**: Fail process boot if Cloudinary missing. Rejected: blocks
  contributors without an account from running auth/profile text tests.

## R11. Auth `me` vs Users get for self

- **Decision**: Both return the same presentation fields for the same user. `GET /users/:id`
  never returns `email` (other-user safe). `me` continues to return `email` for the caller.
- **Rationale**: Email is account identity for self; must not leak on other-user reads
  (FR-007).
- **Alternatives considered**: Include email on get-by-id for self only. Rejected: branched
  response shape is harder to test; `me` already covers self+email.

## R12. Logout placement

- **Decision**: Logout on Profile Complete (gate) and on Account Settings; optional keep on
  Home. Same Phase 2 online-only revoke semantics.
- **Rationale**: Owner clarify answers; Settings is the PRD Phase 3 home for logout.

---

## Dependency justification (Constitution III)

| Package | Version | Purpose | Rejected smaller alternative |
| --- | --- | --- | --- |
| `cloudinary` | 2.11.0 | `utils.api_sign_request` + typed helpers on server | Hand-rolled SHA-1 sign — easy to get param ordering wrong; official helper is maintained |
| `expo-image-picker` | ~58.0.10 | Gallery image pick with permissions | Defer avatar / URL field — rejected by owner; third-party pickers — worse Expo fit |

Lockfiles committed. No `latest` floats.

---

## Explicitly not added

- Follow tables/endpoints/screens
- Posts, feed, visibility
- Video upload / duration checks
- `uploads/complete` (unless implement discovers allowlist gaps — prefer PATCH allowlist)
- User search
- Account deletion / `isActive` workflows
- SQLite profile cache
- Camera capture for avatar (gallery only)
