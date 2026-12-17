# Data Model: Roadmap Phase 3 — User Profile

**Feature**: `specs/003-user-profile` | **Date**: 2026-11-29 | **Research**: [research.md](./research.md)

Phase 3 alters the existing `User` table in one Prisma migration
`<timestamp>_user_profile`. Auth tables from Phase 2 are unchanged. Timestamps remain
`timestamptz` UTC; ids remain UUID v4.

## Server (PostgreSQL via Prisma)

### `User` (extended)

| Field | Type | Rules |
| --- | --- | --- |
| `id` | uuid, PK | Unchanged |
| `email` | text, unique | Unchanged (normalized) |
| `passwordHash` | text | Unchanged; never returned |
| `username` | text, **unique**, **nullable** | Normalized lowercase; `^[a-z0-9_]{3,30}$` when set; unique among non-null |
| `displayName` | text, **nullable** | Trimmed; length 1–50 when set |
| `avatarUrl` | text, **nullable** | Must match Cloudinary allowlist when set (R5); cleared with SQL NULL |
| `bio` | text, **nullable** | Trimmed; length ≤ 160 when set; empty → NULL |
| `createdAt` | timestamptz | Unchanged |
| `updatedAt` | timestamptz | Unchanged (`@updatedAt`) |

**Not added**: any account-level privacy / visibility column (FR-009, SC-008).

**Indexes**:
- Existing unique on `email`.
- New unique on `username` (PostgreSQL UNIQUE allows multiple NULLs — acceptable for incomplete
  profiles).

**Relations**: unchanged (`sessions AuthSession[]`).

### Profile completeness (derived, not a column)

```text
complete ⇔ username IS NOT NULL AND displayName IS NOT NULL
```

- Mobile gate uses this predicate (FR-011a).
- Avatar and bio do not affect completeness.

### Avatar URL allowlist (application rule)

When `avatarUrl` is non-null it MUST:

1. Use `https`.
2. Host `res.cloudinary.com`.
3. Path start with `/{CLOUDINARY_CLOUD_NAME}/image/upload/`.
4. Refer to an asset under folder/public_id prefix `truesee/avatars/{userId}` for the
   **same** user being updated.

Otherwise → `AVATAR_URL_INVALID`.

### State: profile gate (client + derived)

```text
                  register / login / restore
                            │
                            ▼
              ┌── incomplete (username or displayName null)
              │         │
              │         │ successful PATCH with both set
              │         ▼
              └──► complete ──► Home / Profile / Settings
                        │
                        └── later PATCH (partial) stays complete
                            unless somehow both required cleared
                            (API forbids clearing them)
```

### Unchanged tables

- `AuthSession`, `FailedSignInAttempt`, enum `SessionRevokedReason` — no Phase 3 changes.

## Cloudinary (external object store)

| Concern | Rule |
| --- | --- |
| Bytes | Image file stored at Cloudinary; not in PostgreSQL |
| DB | Only `User.avatarUrl` string |
| Folder | `truesee/avatars/{userId}` |
| Types | `image/jpeg`, `image/png` |
| Max size | 5 MiB (client + signature/upload constraints) |
| Secrets | `CLOUDINARY_API_SECRET` server-only |

No local SQLite profile mirror in this phase.

## Validation summary

| Field | Create/Update rule |
| --- | --- |
| username | Required to leave incomplete state; unique case-insensitive; format above |
| displayName | Required to leave incomplete state; 1–50 after trim |
| bio | Optional; ≤ 160 |
| avatarUrl | Optional; allowlist or null |
| email / password | Not updatable via profile PATCH |
