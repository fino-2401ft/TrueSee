# Mobile UI Contract: Share to Profile & Notifications

**Feature**: `specs/005-share-notifications` | **Date**: 2026-12-03  
**Mockup reference**: owner-provided Notifications screen (All/Unread, NEW/EARLIER, typed cards).

## Routes

| Route | Purpose |
| --- | --- |
| `/(app)/notifications` | In-app notification center (BottomNav target) |
| `/(app)/profile` | Own profile — includes Shares surface |
| `/(app)/users/[id]` | Other user profile — includes Shares surface |
| Existing feed / post actions | Share control on post cards |
| Post open target | Existing comments sheet and/or a lightweight post detail route using `GET /posts/:id` |

## Bottom navigation

- Notifications item MUST navigate to `/(app)/notifications` (not `/home`).
- Active state highlights when that route is focused.

## Notifications screen

### Chrome

- Top: brand mark (shared logo component) left-aligned; optional search/filter icons may be non-functional placeholders.
- Title: **Notifications**
- Subtitle: activity-oriented copy (e.g. “Activity & updates”)
- Actions: Mark all as read (double-check); overflow/more may be stubbed

### Filters

- Chips: **All (N)** and **Unread**
- All uses total/relevant count; Unread reflects `unreadCount` (dot when &gt; 0)
- Switching filter reloads or filters the list via `unreadOnly`

### Sections

- **NEW** — unread items from the current result set
- **EARLIER** — read items
- Empty states for no notifications / no unread

### Card anatomy

| Element | Behavior |
| --- | --- |
| Actor avatar | Fallback initials if missing |
| Type badge | LIKE heart, COMMENT bubble, SHARE icon, FOLLOW person-add |
| Body | Bold display name/username + action phrase; comment uses `previewText` |
| Time | Relative (“5m ago”) |
| Trailing | Post thumbnail when `postThumbnailUrl` present; chevron; unread blue dot when `readAt` null |
| Follow CTA | On FOLLOW cards when `actor.isFollowedByMe === false`, show “+ Follow”; success refreshes card state |

### Interactions

1. Tap card → mark read → navigate:
   - LIKE / COMMENT / SHARE → open post (`postId`); comments context preferred for COMMENT
   - FOLLOW → open `/(app)/users/[actorId]`
2. Mark all as read → clear unread UI
3. Pull-to-refresh / focus reload
4. End reached → fetch `nextCursor`

## Profile shares surface

- On own and other profiles, show a **Shares** section or tab listing `GET /users/:id/shares`.
- Each available item shows original author, text/media thumb, and a “Shared” attribution (not labeled as authored by the profile owner).
- Unavailable items show a compact restricted/unavailable row (no crash).
- Tap available item → open original post via `GET /posts/:id`.
- Empty shares: omit section or show calm empty copy without error.

## Feed Share action

- Share remains on post action row.
- On success: update `sharesCount` if this was the first share by me; toast/snack optional.
- Repeat share: success with no count bump.
- Failure (forbidden/offline): inline error, no fake profile row.

## Out of scope UI

- Push permission dialogs, FCM settings
- Forensic/C2PA/Ledger badges as notification types
- Mention notifications
- Functional notification search
