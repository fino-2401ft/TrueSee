# Implementation Plan: Adaptive Hybrid Filtering Recommendations

**Feature**: `specs/009-hybrid-recommendations/`  
**Status**: Completed & Verified

## Architectural Goals

1. Compute personalized `For You` feed and `People You May Know` suggestions **in real time directly from PostgreSQL 18** inside NestJS with **zero offline model training** and **zero Prisma schema migrations**.
2. Enforce **per-post privacy filtering inside SQL** before any scoring logic executes.
3. Preserve TrueSeeFE's **4-layer Clean Architecture** (`domain` → `application` → `infrastructure` → `presentation`), wiring dependencies strictly at the composition root (`TrueSeeFE/app/_layout.tsx`).
4. Keep the mobile experience deterministic under poor networks, rapid tab switching, and pagination scrolls.

## Backend Architecture (`TrueSeeBE`)

| File | Responsibility |
| --- | --- |
| `src/recommendations/recommendations.module.ts` | Registers controller, service, and repository in NestJS DI (`AppModule` import). |
| `src/recommendations/recommendations.controller.ts` | Exposes `GET /api/v1/recommendations/feed` and `GET /api/v1/recommendations/users` with `@ApiBearerAuth()`, `@CurrentSession()`, and `ZodValidationPipe`. |
| `src/recommendations/recommendations.schemas.ts` | Zod query validation schemas (`limit`, `offset`) and error mapping. |
| `src/recommendations/recommendations.dto.ts` | OpenAPI response DTOs (`RecommendedFeedPageDto`, `RecommendedUsersResponseDto`). |
| `src/recommendations/recommendations.repository.ts` | SQL-first candidate retrieval (`listPermittedCandidatePosts` capped at `200`, `getViewerSignals`, `getNeighborInteractions`, exact viewer `isLikedByMe` check even for `>50` likes, and user discovery candidate queries). |
| `src/recommendations/hybrid-scoring.ts` | Pure scoring module: `computeAdaptiveAlpha`, `tokenizeText`, `cosineSimilarity`, `jaccardSimilarity`, `recencyDecay`, `engagementScore`, `scorePostHybrid`, `scoreUserCandidate`. |
| `src/recommendations/recommendations.service.ts` | Orchestrates parallel signal/candidate fetching, neighbor Jaccard weighting (`0.6` likes + `0.4` follows), hybrid scoring, sorting, pagination slicing, and DTO mapping. |
| `prisma/seed-recommendations.ts` | Idempotent realistic clustered seed (`26` users, `4` topic clusters, `48` posts, 2-hop follows, comments, likes, shares) runnable via `npm run prisma:seed:demo`. |

## Mobile Clean Architecture (`TrueSeeFE`)

| Layer | File | Responsibility |
| --- | --- | --- |
| **Domain** | `src/domain/recommendation.ts` | Pure recommendation types (`RecommendationMode`, recommended post/user shapes) with zero React/Expo/SDK imports. |
| **Application** | `src/application/recommendations.ts` | Use cases coordinating authenticated session tokens and repository ports. |
| **Infrastructure** | `src/infrastructure/recommendationsApi.ts` | HTTP adapter calling `/api/v1/recommendations/feed` and `/api/v1/recommendations/users` via `authorizedFetch`. |
| **Composition Root** | `app/_layout.tsx` & `src/presentation/deps.tsx` | Instantiates `recommendationsApi`, injects use cases through app dependencies context. |
| **Presentation** | `src/presentation/PostsScreen.tsx` | `Latest ↔ For You` tab switcher, reason chips, `requestSeqRef` stale-response guard, `loadingMoreRef` pagination lock, and `skipNextRefreshRef` offline fallback banner preservation. |
| **Presentation** | `app/(app)/search.tsx` | Renders `People You May Know` when search input is empty with 1-tap `Follow`/`Following`. |

## Key Design Decisions

- **Real-time SQL + TypeScript scoring over offline Python training**: Avoids stale batch indexes and extra deployment infrastructure on Render free/starter tiers; immediately reflects newly liked/followed accounts on the next request.
- **Zero Prisma migrations**: Reuses existing `User`, `Follow`, `Post`, `Like`, `Comment`, and `Share` tables.
- **Adaptive `α` cold-start curve**: Smoothly transitions from `cold_start` (`α = 0`, 100% content + recency + engagement) to `hybrid` (capped at `α = 0.65` from `13` unique signals onward), preventing collaborative noise for brand-new accounts.
- **SQL-level privacy gate**: Non-permitted posts (`FOLLOWERS` from unfollowed authors) are excluded inside the `WHERE` clause before tokenization or collaborative scoring.

## Verification Strategy

1. **Unit tests**: Validate all scoring primitives, adaptive `α` boundaries, cold-start fallback, reason strings (`hybrid-scoring.spec.ts`), and exact `isLikedByMe` lookup beyond `50` likes (`recommendations.repository.spec.ts`).
2. **PostgreSQL 18 integration tests**: Verify auth (`401`), SQL privacy isolation, `cold_start` vs `hybrid` modes, `People You May Know` ranking, and pagination (`recommendations.spec.ts`) in GitHub Actions against `postgres:18-alpine`.
3. **Mobile tests**: Verify use-case session handling and error mapping (`recommendations.test.ts`).
4. **Device smoke check**: Validate signed release APK (`milestone-3` / `milestone-4`) against live Render API (`https://truesee.onrender.com/api/v1`) on physical Android device.
