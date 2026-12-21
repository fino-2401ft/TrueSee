# AI Collaboration & Verification Log — TrueSee

This log documents concrete, verifiable examples of how the TrueSee team directed AI coding tools with explicit specifications and constraints, audited the generated outputs, caught or rejected defects, and re-verified every fix using automated tests, independent GitHub Actions CI logs, and physical Android hardware.

> All commit SHAs, file paths, and CI run IDs below exist verbatim in the repository history of [`fino-2401ft/TrueSee`](https://github.com/fino-2401ft/TrueSee).

---

## Case 1 — Locking Scope & Architecture Constraints Before Generation

- **Sources & Constraints Given**:
  - [`.specify/memory/constitution.md`](../.specify/memory/constitution.md) (strict inward 4-layer Clean Architecture, zero UI/SDK imports in `domain`, zero secrets committed, `eslint --max-warnings=0`).
  - [`specs/006-messenger-group-chat/spec.md`](../specs/006-messenger-group-chat/spec.md) (`Clarifications — Session 2026-12-03`): required offline send/sync queue as mandatory acceptance scope (`US5`), restricted direct chats to followed/following peers, and required per-member group read receipts (e.g., `"Read by 2 of 3"`).
  - [`docs/deepfake-model-strategy.md`](./deepfake-model-strategy.md): explicitly documented product rules for AI assistance.
- **What Was Rejected / Enforced**:
  - Rejected training a deepfake detector from scratch due to data/compute/accuracy risk; locked pretrained **EfficientNet-B0** exported to ONNX for privacy-first on-device inference.
  - Explicitly banned mock/placeholder detection scores and auto-switching from On-Device (Small) to Server (Large) without explicit per-upload user consent.
  - Enforced hard `< 10s` clip rejection without silent auto-trimming.
- **Verification**:
  - Static check on `TrueSeeFE/src/domain/*.ts`: **0** React, Expo, Axios, SQLite, LiveKit, or ONNX Runtime imports.
  - Unit tests: `deepfake.test.ts`, `deepfakeDetection.test.ts`, `syncPolicy.test.ts`, `messengerSync.test.ts` all pass in CI [`#50631404735`](https://github.com/fino-2401ft/TrueSee/actions/runs/50631404735).

---

## Case 2 — Catching & Rejecting Faulty AI Fallback Logic (`4943b31`)

- **Context**: During mobile API client stabilization across `health`, `posts`, `uploads`, and `users` (earlier work co-authored with Claude Opus 5.5), network-failure handling was reviewed against [`run.md`](../run.md).
- **What AI Generated**:
  - Automatic retry against `http://127.0.0.1:3000/api/v1` whenever a request failed or timed out in `healthClient.ts`, `postsApi.ts`, `uploadsApi.ts`, and `usersApi.ts`.
- **What the Team Caught & Rejected**:
  - The fallback doubled worst-case timeout wait to **20 seconds**.
  - It created inconsistent behavior with `auth` and `messages` clients (which never retried `127.0.0.1`).
  - It can **never** succeed against a deployed HTTPS backend (Render Cloud).
- **Action Taken & Verification**:
  - Commit [`4943b31`](https://github.com/fino-2401ft/TrueSee/commit/4943b31cadee86e875f1a853691db52e11cd7902) (`fix(mobile): remove the 127.0.0.1 retry from API clients`) removed **316 lines** of redundant fallback logic, enforced `EXPO_PUBLIC_API_BASE_URL` as the single source of truth, and updated `TrueSeeFE/__tests__/infrastructure/healthClient.test.ts`.

---

## Case 3 — Auditing AI-Generated Hybrid Recommendations (`5af91b7` → `6576a64`)

- **Context & Criteria**: After generating the initial Adaptive Hybrid Filtering feature ([`5af91b7`](https://github.com/fino-2401ft/TrueSee/commit/5af91b798ce47ed5cd1b8b97454e25f305dff5b5) + LF normalization [`135303c`](https://github.com/fino-2401ft/TrueSee/commit/135303cb2d659f8ceb49d368ab59a9305dff5b5)), the team audited both backend repository queries and mobile feed state management line-by-line before shipping the release APK.
- **3 Defects Caught in AI Output**:
  1. **Incorrect `isLikedByMe` for popular posts (`>50` likes)**: `TrueSeeBE/src/recommendations/recommendations.repository.ts` fetched at most 50 likes per post and searched for the viewer inside that truncated sample, returning `isLikedByMe = false` even when the viewer had already liked the post.
  2. **Tab race condition & duplicate pagination**: In `TrueSeeFE/src/presentation/PostsScreen.tsx`, an older request from `Latest` could overwrite state after switching to `For You`, and rapid scroll events could issue concurrent fetches for the same `offset`.
  3. **Offline banner overwrite**: Automatic refresh on tab switch cleared the visible fallback message `Showing latest feed while offline.`
- **Action Taken & Verification**:
  - Commit [`6576a64`](https://github.com/fino-2401ft/TrueSee/commit/6576a64ca6a9755f75836f7eb15b6964a4e838d4) (`fix(recommendations): harden >50-like lookup, feed tab race guard, and offline banner`) fixed all 3 defects and added a dedicated regression unit test [`TrueSeeBE/test/unit/recommendations/recommendations.repository.spec.ts`](../TrueSeeBE/test/unit/recommendations/recommendations.repository.spec.ts).
  - Verified by **Fastlane Release Run [`#50625587278`](https://github.com/fino-2401ft/TrueSee/actions/runs/50625587278)** (`milestone-3`) and **CI Run [`#50631404735`](https://github.com/fino-2401ft/TrueSee/actions/runs/50631404735)** (`f8d75f2`).

---

## Case 4 — Debugging Fastlane CI & Flaky Integration Tests from Real Logs (`e375058` → `f8d75f2`)

- **Context**: Initial automated release workflow ([`e375058`](https://github.com/fino-2401ft/TrueSee/commit/e375058384f338fc47c2f0aebed654cfe5a62e85)) and backend integration tests were validated against real GitHub Actions runners and a physical **Samsung Galaxy S23**.
- **5 Real Failures Caught & Fixed**:
  1. [`06447e3`](https://github.com/fino-2401ft/TrueSee/commit/06447e3138419532b1acfd32d518c3870e0c9e56) — `android-actions/setup-android@v3` failed on deprecated `tools` package → switched to `packages: platform-tools`.
  2. [`a3d728f`](https://github.com/fino-2401ft/TrueSee/commit/a3d728f4aeb702f2db4af6a081568d692ed4ac61) — ESLint scanned Ruby gems inside `vendor/bundle/` → moved Ruby/Fastlane setup *after* the JS quality gate.
  3. [`45664f4`](https://github.com/fino-2401ft/TrueSee/commit/45664f46e6271ccecf766768a629d419c4f65868) — Expo CJS loader failed resolving external `./plugins/withReleaseSigning` → inlined `injectReleaseSigning` / `withReleaseSigning` directly inside `TrueSeeFE/app.config.ts`.
  4. [`6cdf2c5`](https://github.com/fino-2401ft/TrueSee/commit/6cdf2c5115bb9bc46bcef1c8af6566b2d0416efb) — Installed APK crashed at launch on Samsung S23 (`EXPO_PUBLIC_APP_ENV is missing or invalid`) → set `EXPO_PUBLIC_APP_ENV=development` and normalized trailing `/health` or `/` from `EXPO_PUBLIC_API_BASE_URL` in CI.
  5. [`f8d75f2`](https://github.com/fino-2401ft/TrueSee/commit/f8d75f2a6fe5f9f5edbf9b2deb8b63a3e7d52e21) — Flaky timestamp-tie failure in `TrueSeeBE/test/integration/users-search-profile.spec.ts` across CI runs → staggered fixture `createdAt` timestamps deterministically.
- **Verification**:
  - **CI Run [`#50631404735`](https://github.com/fino-2401ft/TrueSee/actions/runs/50631404735)** (`f8d75f2`): **SUCCESS** (`1m 14s`, backend unit + PG 18 integration + mobile Jest).
  - **Release Run [`#50625587278`](https://github.com/fino-2401ft/TrueSee/actions/runs/50625587278)** (`6576a64`): **SUCCESS** (`13m 11s`, APK signed & verified via `apksigner`).

---

## Evidence Tier Summary (Honest Classification)

| Area | Highest Evidence Tier Present | Notes |
| --- | --- | --- |
| Clean Architecture (`src/domain/` purity) | Static inspection of source tree | 0 UI/SDK imports in `TrueSeeFE/src/domain/*.ts` |
| Backend unit + PG 18 integration + Mobile Jest | Independent CI log matching exact SHA | Run `#50631404735` on `f8d75f2` |
| Signed Android Release APK pipeline | Independent CI log + `apksigner` verification | Run `#50625587278` (superseded by `milestone-4` release) |
| Negative CI gate proof (`T056`) | Recorded commits + reverts + report | [`specs/001-local-foundation/phase-completion-report.md`](../specs/001-local-foundation/phase-completion-report.md) (`7528716`, `28b1eb9`, `74aa368`) |
| UI flows, Video Calls, `For You`, `People You May Know` | Real Android screenshots in `docs/screenshots/` | Visual proof; live end-to-end verification performed during oral defense |
| On-device `truesee_b0.onnx` inference | Model weights + JSON eval artifacts + source code + unit tests | CI uses fake scorer; physical-device offline scan demonstrated live during defense |
| iOS build & runtime | Static cross-platform analysis only | Not built/verified in this release cycle (no macOS/Xcode runner) |
