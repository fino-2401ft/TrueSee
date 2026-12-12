# Quickstart & Acceptance: Roadmap Phase 4 — Follow / Unfollow

**Feature**: `specs/004-user-follow` | Contracts:
[follows.openapi.yaml](./contracts/follows.openapi.yaml),
[mobile-follow-screens.md](./contracts/mobile-follow-screens.md) | Data:
[data-model.md](./data-model.md)

Results of sections A-D feed the Phase 4 completion report.

## Prerequisites

- Phase 3 acceptance is complete (profile gate + profile edit + avatar upload).
- Docker/Postgres and both projects run locally.
- Two test accounts exist with completed profiles (A and B).
- Android physical device is connected for mobile checks.

## A. Automated checks

```powershell
cd TrueSeeBE
npm ci; npm run prisma:migrate; npm run typecheck; npm run lint; npm run format:check
npm test
npm run test:integration

cd ..\TrueSeeFE
npm ci; npm run typecheck; npm run lint; npm run format:check; npm test
```

Expected: all commands exit 0.

## B. API scenarios (backend: `npm run start:dev`)

Base: `/api/v1`. Use bearer token for A and B.

| # | Steps | Expected |
| --- | --- | --- |
| B1 | A calls `POST /users/{B.id}/follow` | 200, `isFollowing=true`, counts reflect relation |
| B2 | A repeats `POST /users/{B.id}/follow` | 200, still single relation (idempotent) |
| B3 | A calls `DELETE /users/{B.id}/follow` | 200, `isFollowing=false` |
| B4 | A repeats `DELETE /users/{B.id}/follow` | 200, still not following (idempotent) |
| B5 | A calls `POST /users/{A.id}/follow` | 403 `FORBIDDEN` (self-follow blocked) |
| B6 | No token on follow/list routes | 401 `UNAUTHENTICATED` |
| B7 | `GET /users/{B.id}` as A | includes `followerCount`, `followingCount`, `isFollowedByMe` |
| B8 | `GET /users/{B.id}/followers` with `limit` | page returns `items[]` + `nextCursor` |
| B9 | Fetch next page with `cursor` | no duplicate ids across pages |
| B10 | Unknown target id on follow/list/profile | 404 `NOT_FOUND` |

## C. Mobile scenarios (physical device)

```powershell
adb reverse tcp:3000 tcp:3000; adb reverse tcp:8081 tcp:8081
cd TrueSeeFE; npx expo start --dev-client
```

| # | Steps | Expected |
| --- | --- | --- |
| C1 | Sign in as A and open B profile by id | shows identity + follow counts + Follow button |
| C2 | Tap Follow | button flips to Unfollow; counts update |
| C3 | Tap Follow again (if exposed by retry/refresh path) | still following, no duplicate effect |
| C4 | Tap Unfollow | button returns to Follow; counts revert |
| C5 | Open B Followers list after follow | includes A in list |
| C6 | Open A Following list after follow | includes B in list |
| C7 | Seed >1 page, scroll/load more | next page loads, no duplicates |
| C8 | Open own profile by own id route | no Follow/Unfollow control for self |
| C9 | Disconnect network then tap Follow | clear unreachable error, no fake local success |
| C10 | Use expired session and open follow route | redirected to login path |

## D. Exit criteria checklist (`prd.md` §13 Phase 4)

- [ ] Follow is one-way, immediate, and has no approval state.
- [ ] Unfollow works and immediately affects relationship state.
- [ ] Self-follow and duplicate follow are prevented.
- [ ] Profile shows follower/following counts and follow state for viewer.
- [ ] Followers/following lists exist and are paginated.

## E. Notes for next phase handoff

- Phase 4 establishes relationship graph only.
- Verification that follow gates `FOLLOWERS` post visibility is part of Phase 5 feed/post acceptance.
