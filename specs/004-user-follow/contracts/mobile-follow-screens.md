# Mobile UI Contract: Follow / Unfollow (Roadmap Phase 4)

**Feature**: `specs/004-user-follow` | **Date**: 2026-11-29

English-only UI copy. Keep Phase 3 profile completion gate and settings/logout behavior intact.

## Route tree additions

```text
app/
  (app)/
    home.tsx                      # entry point can navigate to user profile by id
    users/
      [id].tsx                    # other-user profile with follow controls
      [id]/followers.tsx          # paginated followers list
      [id]/following.tsx          # paginated following list
```

Phase 4 does not replace own-profile edit route from Phase 3.

## Layer responsibilities

| Layer | Responsibilities |
| --- | --- |
| `domain` | Follow-related types (counts/state/list page), error-to-message mapping |
| `application` | follow/unfollow/list use cases, pagination orchestration, retry-safe screen actions |
| `infrastructure` | `followsApi` route calls and cursor parameter handling |
| `presentation` | Other-user profile and follow list screens, loading/empty/error states |

No direct `fetch` or business logic in screen components.

## Screen: Other User Profile (`/users/[id]`)

**Inputs**:
- route param `id` (target user id)
- authenticated viewer from session store

**Shows**:
- public identity fields: username, displayName, avatar, bio
- follow summary: follower count, following count, `isFollowedByMe`
- CTA:
  - `Follow` when `isFollowedByMe=false`
  - `Unfollow` when `isFollowedByMe=true`
- links/buttons to `Followers` and `Following` list screens

**Rules**:
- If target id equals viewer id: no Follow/Unfollow CTA.
- Follow and unfollow actions disable button while request in-flight.
- On success, refresh follow summary state from API response.

## Screen: Followers List (`/users/[id]/followers`)

**Shows**:
- list rows with avatar, displayName, username
- load-more behavior using cursor pagination
- empty state when list has no items
- error state with retry action

## Screen: Following List (`/users/[id]/following`)

Same UI contract as Followers List, but data source is following edges.

## State handling contract

| State | Behavior |
| --- | --- |
| Initial loading | skeleton or spinner; no stale hardcoded values |
| Action pending (follow/unfollow) | CTA disabled, optional inline progress |
| Network failure | show non-blocking message; keep last known state |
| Not found user id | dedicated not-found state |
| Unauthenticated/session expired | redirect to login per existing auth flow |

## Explicitly out of scope for Phase 4 UI

- User search entry flow (Phase 9)
- Feed/post visibility UI (Phase 5+)
- Likes/comments/chat/calls/deepfake surfaces
- Offline queue for follow/unfollow
