# Tasks: Adaptive Hybrid Filtering Recommendations

**Feature**: `specs/009-hybrid-recommendations/`  
**Status**: All tasks completed and verified on CI

## Phase 1: Backend Scoring & API (`TrueSeeBE`)

- [x] **T001** Implement pure scoring functions in `src/recommendations/hybrid-scoring.ts` (`computeAdaptiveAlpha`, `tokenizeText`, `cosineSimilarity`, `jaccardSimilarity`, `recencyDecay`, `engagementScore`, `scorePostHybrid`, `scoreUserCandidate`).
- [x] **T002** Implement Zod query validation schemas and OpenAPI DTOs (`recommendations.schemas.ts`, `recommendations.dto.ts`).
- [x] **T003** Implement SQL-first repository queries (`recommendations.repository.ts`) enforcing `authorId = viewerId`, `PUBLIC`, or `FOLLOWERS` from followed authors inside the candidate query.
- [x] **T004** Implement orchestration service (`recommendations.service.ts`) combining neighbor Jaccard weights (`0.6` likes + `0.4` follows) and adaptive `α`.
- [x] **T005** Expose `GET /api/v1/recommendations/feed` and `GET /api/v1/recommendations/users` (`recommendations.controller.ts`) and register `RecommendationsModule` in `AppModule`.
- [x] **T006** Add backend unit tests (`test/unit/recommendations/hybrid-scoring.spec.ts`) and PG 18 integration tests (`test/integration/recommendations.spec.ts`). (`5af91b7`)

## Phase 2: Mobile Clean Architecture Integration (`TrueSeeFE`)

- [x] **T007** Add pure domain types in `src/domain/recommendation.ts` (zero UI/SDK imports).
- [x] **T008** Add recommendation use cases in `src/application/recommendations.ts` and HTTP client adapter in `src/infrastructure/recommendationsApi.ts`.
- [x] **T009** Wire recommendation dependencies at composition root (`app/_layout.tsx`, `src/presentation/deps.tsx`).
- [x] **T010** Add `For You` tab with reason chips and offline fallback in `src/presentation/PostsScreen.tsx`.
- [x] **T011** Render `People You May Know` with 1-tap `Follow`/`Following` on empty query in `app/(app)/search.tsx`.
- [x] **T012** Add mobile application unit tests in `__tests__/application/recommendations.test.ts`. (`5af91b7`, LF normalized in `135303c`)

## Phase 3: Review Audit & Hardening

- [x] **T013** Fix `isLikedByMe` lookup in `recommendations.repository.ts` so posts with `>50` likes accurately reflect viewer state, and add regression unit test `test/unit/recommendations/recommendations.repository.spec.ts`. (`6576a64`)
- [x] **T014** Harden `PostsScreen.tsx` with `requestSeqRef` stale-tab race guard, `loadingMoreRef` pagination deduplication, and `skipNextRefreshRef` offline banner preservation. (`6576a64`)

## Phase 4: Clustered Demo Data & Verification

- [x] **T015** Create idempotent realistic seed script `TrueSeeBE/prisma/seed-recommendations.ts` (`26` users across `4` clusters, `48` posts, 2-hop follow graph, threaded comments, likes, shares; accounts `newbie@truesee.demo`, `dev_fan@truesee.demo`, `maya@truesee.demo`). (`5182c00`)
- [x] **T016** Fix timestamp tie flake in `test/integration/users-search-profile.spec.ts` and verify full dual-job CI (`#50631404735`, `365/365` tests across `56` suites). (`f8d75f2`)
- [x] **T017** Document SDD traceability artifacts (`specs/009-hybrid-recommendations/spec.md`, `plan.md`, `tasks.md`) and link in `README.md`.
