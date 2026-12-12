# Implementation Plan: Roadmap Phase 2 — Registration, Login, Logout

**Branch**: `002-user-auth` (work lands on `main`, as in Phase 1) | **Date**: 2026-11-23 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-user-auth/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Add email and password accounts with one active session per account.

**Backend** (new `AuthModule` in `TrueSeeBE/`):
- Five REST endpoints under `/api/v1/auth`: `register`, `login`, `refresh`, `logout` and `me`.
- Passwords hashed with Argon2id.
- Opaque access tokens (15 minutes) and refresh tokens (7 days), stored only as SHA-256 hashes
  on an `AuthSession` row. Every refresh rotates both tokens. A new login or register supersedes
  older sessions. Logout revokes the session.
- Per-email sign-in limit (5 failures per rolling 15 minutes) backed by a
  `FailedSignInAttempt` table.
- A global deny-by-default guard with a four-route public allowlist.
- New stable error codes.

**Mobile** (`TrueSeeFE/`):
- Expo Router with Login (the default), Register and a minimal Home showing id, email and a
  Logout button.
- A Zustand auth store.
- Tokens kept only in `expo-secure-store`.
- Single-flight refresh on 401.
- The Phase 1 health check reused as a status line on Login.

Decisions and versions: [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript 6.0.3 (`strict`) on Node.js 22 LTS. Unchanged from Phase 1.

**Primary Dependencies**:
- **Existing**: NestJS 12.6, Zod 4, Prisma 7.10.1, nestjs-pino 5, Expo SDK 58 / React Native 0.88.1.
- **New backend**: `argon2` 0.45.2.
- **New mobile**: `expo-router` ~58.0.32 with its peers `react-native-screens`,
  `react-native-safe-area-context`, `expo-linking` and `expo-constants`; `zustand` 5.1.0;
  `expo-secure-store` ~58.0.3.
- Justification: [research.md § Dependency justification](./research.md#dependency-justification-constitution-iii).

**Storage**:
- PostgreSQL 18. One new migration adds `User`, `AuthSession` and `FailedSignInAttempt`
  ([data-model.md](./data-model.md)).
- On the device: one SecureStore key. No SQLite or AsyncStorage.

**Testing**:
- Backend: Jest 30 + ts-jest, Supertest against `truesee_test`, integration run in band.
- Mobile: Jest 30 + `jest-expo` 58 + React Native Testing Library, plus
  `expo-router/testing-library` for the route gate.

**Target Platform**: Backend on Node 22 (Windows dev, Ubuntu CI). Android 8.0+ (API 26+) physical
device is the acceptance platform. iOS is not a gate (SC-009).

**Project Type**: Mobile app + API (two independent npm projects; unchanged).

**Performance Goals**:
- Each auth endpoint p95 under 500 ms locally, dominated by one Argon2id hash or verify (about
  50–150 ms).
- `me` and the guard: one indexed lookup.
- Cold start to the first screen in 3 seconds or less, counting the SecureStore read.
- Register on the device in under 2 minutes, end to end (SC-001).

**Constraints**:
- Tokens never in logs, plain storage or the Zustand store.
- No signing secret is required.
- Fixed public allowlist (Constitution V).
- No Phase 3+ scope (FR-018).
- The dev client must be rebuilt from a path without spaces after the native modules are added.

**Scale/Scope**: 5 endpoints, 3 tables, 1 migration, 4 routes / 3 screens plus a loading
screen, about 8 new error codes, 4 new environment variables (all optional).

All Technical Context unknowns are resolved in research R1–R20. No `NEEDS CLARIFICATION` remains.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitution version: **1.0.1**.

| Principle | Pre-research | Post-design | Evidence |
| --- | --- | --- | --- |
| I. Phase-Gated, Spec-Driven Delivery | PASS | PASS | Phase 1 confirmed; spec → clarify → plan followed; only auth scope; research "Explicitly not added" list; no profile fields (FR-014, FR-018) |
| II. Modular Architecture & Clean Layering | PASS | PASS | Backend: first feature module `auth/` with a thin controller, services (password, session, rate limit) and a Prisma repository; guard and pipe in `common/`. Mobile: four layers, with route files in `app/` composing only ([mobile contract § Layer boundaries](./contracts/mobile-auth-screens.md#layer-boundaries)) |
| III. Approved Stack & Dependency Discipline | PASS | PASS | Expo Router and Zustand are the recorded D3/D4 choices; every new package justified with a rejected smaller alternative; exact pins or SDK-aligned `~` ranges plus lockfiles; owner approval requested below |
| IV. Offline-First Data Integrity | N/A | N/A | No user-created content yet; schema change ships with a Prisma migration; offline login fails cleanly without partial state |
| V. Security by Default | PASS | PASS | Argon2id (R1); tokens hashed at rest and kept in OS secure storage (R2, R14); deny-by-default guard plus an allowlist enumeration test (R10); per-email rate limit (R5); same error for unknown email and wrong password, with timing equalised (R6); Zod validation at the boundary (R8); redaction extended (R18); no secrets added |
| VI. Privacy & Responsible Deepfake | PASS | PASS | Only email and password hash collected; email redacted from logs; no deepfake artifacts |
| VII. Test-First for Core Logic | PASS | PASS | Tests written first for policy, session state machine, rate limiter and refresh single-flight; each endpoint covered for success, validation, unauthenticated and rate limit (where applicable); login and register UI flows covered by RNTL router tests plus manual device runs (R17). There is no "unauthorized" case: Phase 2 has no resource owned by another user (recorded in Complexity Tracking) |
| VIII. Code Quality & Maintainability | PASS | PASS | Same strict TypeScript, ESLint, Prettier and LF settings; UTC timestamps; no new lint exceptions planned |
| IX. Performance, Scalability & Reliability | PASS | PASS | Indexed token-hash lookups; atomic rotation via a conditional update (R3); 10-second client timeout; 3-second SecureStore restore cap; no list endpoints |
| X. Documentation & Traceability | PASS | PASS | Swagger via decorators with bearer auth; README section for first user and the `AUTH_*` variables (FR-017); ARCHITECTURE updated with the auth flow; docs in English |
| XI. AI Coding Agent Conduct | PASS | PASS | Plan stops before tasks and implementation; dependencies and the R4 interpretation submitted for owner approval; no edits to `prd.md`, `.specify/` or `.cursor/` during implement |
| Workflow: Git/CI | PASS | PASS | Conventional Commits on `main`; CI unchanged in shape and needs no new secrets; new tests run automatically |

**Gate result**: PASS with one recorded exception (see Complexity Tracking).

## Project Structure

### Documentation (this feature)

```text
specs/002-user-auth/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output (acceptance script)
├── contracts/
│   ├── auth.openapi.yaml
│   └── mobile-auth-screens.md
├── checklists/
│   └── requirements.md
└── tasks.md             # Created by /speckit-tasks (not by this command)
```

### Source Code (repository root)

New (`+`) and changed (`~`) paths only:

```text
TrueSee/
├── ~ README.md                         # register first user; AUTH_* variables (FR-017)
├── ~ ARCHITECTURE.md                   # auth flow, session model, navigation tree
│
├── TrueSeeBE/
│   ├── ~ package.json / package-lock.json   # + argon2
│   ├── ~ .env.example                        # + AUTH_* (commented defaults)
│   ├── prisma/
│   │   ├── ~ schema.prisma                   # + User, AuthSession, FailedSignInAttempt, enum
│   │   └── + migrations/<ts>_auth/migration.sql
│   ├── src/
│   │   ├── ~ app.module.ts                   # + AuthModule, APP_GUARD
│   │   ├── ~ app.setup.ts                    # Swagger addBearerAuth
│   │   ├── ~ config/env.schema.ts            # + AUTH_* (R11)
│   │   ├── ~ logging/redaction.ts            # + passwordHash, email
│   │   ├── common/
│   │   │   ├── ~ error-codes.ts              # + R9 codes
│   │   │   ├── ~ http-exception.filter.ts    # maps AppError → envelope, Retry-After
│   │   │   ├── + app-error.ts                # typed error: code + status (+ headers)
│   │   │   ├── + zod-validation.pipe.ts
│   │   │   ├── + public.decorator.ts
│   │   │   └── + current-session.decorator.ts
│   │   ├── ~ health/health.controller.ts     # + @Public()
│   │   └── + auth/
│   │       ├── auth.module.ts
│   │       ├── auth.controller.ts            # thin; 5 routes
│   │       ├── auth.service.ts               # register / login / refresh / logout / me orchestration
│   │       ├── auth.schemas.ts               # Zod request schemas
│   │       ├── auth.dto.ts                   # Swagger DTO classes
│   │       ├── access-token.guard.ts         # global guard
│   │       ├── password.service.ts           # argon2 hash / verify, dummy hash
│   │       ├── password-policy.ts            # pure (FR-019)
│   │       ├── email.ts                      # pure normalize / validate
│   │       ├── tokens.ts                     # pure generate + sha256
│   │       ├── session.service.ts            # issue / supersede / rotate / revoke
│   │       ├── sign-in-limiter.service.ts    # FailedSignInAttempt window logic
│   │       └── auth.repository.ts            # Prisma access (port for unit tests)
│   └── test/
│       ├── unit/auth/                        # policy, email, tokens, session, limiter, guard, pipe
│       ├── unit/logging/redaction.spec.ts    # ~ new keys
│       └── integration/
│           ├── + auth-register.spec.ts
│           ├── + auth-login.spec.ts          # includes rate limit
│           ├── + auth-refresh.spec.ts        # rotation, replay, supersede
│           ├── + auth-logout-me.spec.ts
│           ├── + public-routes.spec.ts       # allowlist enumeration
│           └── ~ create-test-app.ts          # table truncation helper
│
└── TrueSeeFE/
    ├── ~ package.json / package-lock.json    # main: expo-router/entry; + deps
    ├── ~ app.json                            # + expo-router, expo-secure-store plugins; scheme
    ├── − App.tsx  − index.ts                 # replaced by expo-router entry (R16)
    ├── + app/
    │   ├── _layout.tsx                       # restore session, loading screen, auth gate
    │   ├── index.tsx
    │   ├── (auth)/_layout.tsx  login.tsx  register.tsx
    │   └── (app)/_layout.tsx  home.tsx
    ├── src/
    │   ├── domain/        + auth.ts (types, codes, validators, messages)
    │   ├── application/   + authStore.ts  register.ts  signIn.ts  signOut.ts  restoreSession.ts  loadCurrentUser.ts
    │   ├── infrastructure/+ authApi.ts  authorizedFetch.ts  secureSessionStore.ts
    │   └── presentation/  + LoginScreen.tsx  RegisterScreen.tsx  HomeScreen.tsx  LoadingScreen.tsx  BackendStatusLine.tsx  useAuthStore.ts
    │                      − AppShellScreen.tsx
    └── __tests__/         mirrors src/ + app/ router gate test; − AppShellScreen.test.tsx
```

**Structure Decision**: Keep the two-project layout (Phase 1 D1).

- **Backend**: `auth/` is the first feature module. Pure functions (`password-policy`, `email`,
  `tokens`) are unit-tested without Nest. `auth.repository.ts` is the only file in the module that
  touches Prisma, so `session.service` and `sign-in-limiter.service` can be unit-tested with an
  in-memory fake. The global guard and `@Public()` live in `common/` and `auth/` so later modules
  inherit protection.
- **Mobile**: the Expo Router `app/` directory is introduced as planned in Phase 1. It holds only
  composition; logic stays in `src/` layers. Removing `App.tsx`, `index.ts` and `AppShellScreen`
  is required because Expo Router owns the entry point (R16).

## Owner approvals requested with this plan

1. **New runtime dependencies** in
   [research.md § Dependency justification](./research.md#dependency-justification-constitution-iii):
   `argon2`, `expo-secure-store`, `expo-router` with its four peers, and `zustand`.
2. **Opaque tokens instead of JWT** (R2). This adds no secret and allows immediate revocation;
   the cost is one indexed database lookup per protected request.
3. **Logout is blocked while offline** (R4). This was already decided by you on 2026-11-23 and
   is listed here only for traceability: local credentials are removed only after the server
   confirms the logout or reports that the session is already invalid.
4. **Per-email lock trade-off** (R5): someone who knows an email can lock that account's sign-in
   for 15 minutes.
5. **Phase 1 shell retired** (R16): `AppShellScreen` and `App.tsx` are removed, and the health
   check is kept as a status line on Login.
6. **Native rebuild** of the Android dev client is required, from `C:\work\TrueSeeFE`.
7. **The Principle VII exception** recorded in Complexity Tracking below (no "unauthorized"
   test case in Phase 2).

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Principle VII: Phase 2 endpoint tests omit the "unauthorized" case (authenticated but not permitted) | `me` and `logout` act only on the caller's own session, and `register`, `login` and `refresh` are public. No Phase 2 resource belongs to another user, so there is no authorization decision to test. Tests do cover a revoked or superseded session (the nearest negative case). The first real authorization tests arrive with Phase 3 profile editing. **Removal deadline: Roadmap Phase 3.** | Inventing a cross-user endpoint just to test it would add Phase 3 scope (Constitution I, FR-018). |
