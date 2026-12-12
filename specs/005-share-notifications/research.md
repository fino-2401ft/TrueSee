# Research: Share Post to Profile & In-App Notifications

**Feature**: `specs/005-share-notifications` | **Date**: 2026-12-03 | **Plan**: [plan.md](./plan.md)

All Technical Context unknowns are resolved as Decision / Rationale / Alternatives.

---

## R1. Share semantics (count vs profile surface)

- **Decision**: Keep a single `PostShare` row as the durable share-to-profile association. Sharing increments the post’s share count once per `(userId, postId)` and makes that post appear on the sharer’s profile for other signed-in viewers.
- **Rationale**: Matches owner wording (“show that post in bio”) without inventing a second “reshare post” entity that duplicates content.
- **Alternatives considered**:
  - Native OS share sheet / deep link only (PRD FR-SOC-07 sketch). Rejected for this feature: owner requires profile visibility.
  - Create a new authored post that copies text/media. Rejected: duplicates content, breaks authenticity provenance, harder visibility rules.

## R2. Idempotent share uniqueness

- **Decision**: Add `@@unique([postId, userId])` on `PostShare`. `POST /posts/:id/share` upserts or catches unique violation and returns success without a second count increment.
- **Rationale**: Current create-only share can throw on retry and inflate counts if uniqueness is missing; spec requires idempotency.
- **Alternatives considered**:
  - Return `409` on duplicate. Rejected: noisy for mobile retries.
  - Soft-delete/re-share cycles. Rejected: out of scope.

## R3. Profile shares API shape

- **Decision**: Add `GET /users/:id/shares?cursor=&limit=` returning shared posts as `ProfileShareItem` (share metadata + original `Post` projection when the viewer may see it; otherwise a restricted placeholder).
- **Rationale**: Profile currently filters the global feed client-side by author; that cannot discover shares. A dedicated cursor list is clear and Constitution IX–compliant.
- **Alternatives considered**:
  - Interleave authored + shared in one timeline endpoint. Deferred: more UI/sort complexity; can compose client-side later.
  - Only return share ids. Rejected: forces N+1 client fetches.

## R4. Post detail for open-from-share / notification

- **Decision**: Add `GET /posts/:id` with the same visibility rules as feed inclusion (author, PUBLIC, or FOLLOWERS if viewer follows author).
- **Rationale**: Notifications and profile share rows need a stable open target; feed-only access is insufficient.
- **Alternatives considered**:
  - Reuse feed search client-side. Rejected: fragile and incomplete.
  - Embed full post only in notification payload. Rejected: stale data and large payloads.

## R5. Notification model and types

- **Decision**: New `Notification` table with:
  - `recipientId`, `actorId`, `type` ∈ `LIKE | COMMENT | SHARE | FOLLOW`
  - optional `postId`, optional `commentId`
  - `readAt` nullable, `createdAt`
  - optional short `previewText` for comment snippets
- **Rationale**: Covers FR-006 and mockup card fields without preferences/FCM tables.
- **Alternatives considered**:
  - Polymorphic JSON-only payload. Rejected: weaker querying/indexing for unread filters.
  - Include MENTION / FORENSIC types. Rejected: out of scope per spec assumptions.

## R6. When notifications are created

- **Decision**:
  - Like → notify post author if actor ≠ author (on successful like; skip if already liked / no-op like that creates no new like — only when a like row is newly created).
  - Comment → notify post author if actor ≠ author.
  - Share → notify post author if actor ≠ author (only when a new `PostShare` row is created).
  - Follow → notify followee if actor ≠ followee (only when a new `Follow` edge is created).
- **Rationale**: Spec forbids self-notifications; idempotent social actions must not spam.
- **Alternatives considered**:
  - Aggregate “B and 3 others liked”. Deferred: mockup shows one-actor cards.
  - Notify on unlike/unfollow. Rejected: not in mockup/spec.

## R7. Module boundaries for create hooks

- **Decision**: `NotificationsModule` exports `NotificationsService.createSocialNotification(...)`. `PostsService` (like/comment/share) and `FollowsService` (follow) call it after successful state change. Controllers stay thin.
- **Rationale**: Constitution II — feature modules communicate via exported services, not repositories.
- **Alternatives considered**:
  - Domain events bus. Rejected: YAGNI for current scale.
  - Controllers writing notifications. Rejected: business logic in controllers.

## R8. Notification list UX mapping (NEW / EARLIER / filters)

- **Decision**:
  - API: `GET /notifications?cursor=&limit=&unreadOnly=`
  - Client grouping: **NEW** = unread items in the loaded set; **EARLIER** = read items (spec assumption).
  - Mark one read: `POST /notifications/:id/read` (or PATCH); mark all: `POST /notifications/read-all`.
  - Opening a notification marks it read then navigates.
- **Rationale**: Matches mockup with minimal server rules; avoids ambiguous time-threshold NEW buckets.
- **Alternatives considered**:
  - Server-computed NEW window (e.g. 24h). Deferred: extra config with little demo value.
  - Realtime socket push for new notifications. Deferred: out of scope; pull on screen focus is enough.

## R9. Follow affordance on follow notification cards

- **Decision**: Notification list DTO includes `actor` public profile fields plus `actorIsFollowedByMe`. UI shows “+ Follow” when type is FOLLOW and `actorIsFollowedByMe === false`; tapping Follow calls existing follow endpoint.
- **Rationale**: Mockup shows Follow CTA on follow cards.
- **Alternatives considered**:
  - Always hide Follow CTA. Rejected: misses mockup.
  - Embed follow mutation inside notifications API. Rejected: duplicates Follows module.

## R10. Bottom navigation wiring

- **Decision**: Add Expo route `/(app)/notifications` and point BottomNav Notifications item to it (currently incorrectly routes to `/home`).
- **Rationale**: Spec FR-011; existing chrome already has the slot.
- **Alternatives considered**:
  - Modal-only notifications. Rejected: mockup is a full screen with bottom nav.

## R11. Offline behavior

- **Decision**: Share and notification inbox are online-only for this feature. Failures show retryable error; no SQLite notification cache required.
- **Rationale**: Spec assumptions; avoids expanding Sync Engine scope.
- **Alternatives considered**:
  - Queue shares offline. Deferred: not requested; share already not in offline post queue.

## R12. Error codes

- **Decision**: Reuse existing stable codes (`UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_FAILED`) for share visibility failures and missing notifications. Add `NOTIFICATION_NOT_FOUND` only if the project’s error catalog pattern requires feature-specific codes; otherwise `NOT_FOUND` is enough.
- **Rationale**: Constitution V prefers stable machine-readable codes without message parsing.
- **Alternatives considered**:
  - New code per notification type failure. Rejected: noise.

---

## Outcomes

No remaining NEEDS CLARIFICATION items in Technical Context. Design proceeds with R1–R12.
