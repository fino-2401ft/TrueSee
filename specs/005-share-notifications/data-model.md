# Data Model: Share Post to Profile & In-App Notifications

**Feature**: `specs/005-share-notifications` | **Date**: 2026-12-03 | **Research**: [research.md](./research.md)

## Server (PostgreSQL via Prisma)

### `PostShare` (existing — hardened)

| Field | Type | Rules |
| --- | --- | --- |
| `id` | uuid | Primary key (may remain for row identity) |
| `postId` | uuid, FK → `Post.id` | Cascades on post delete |
| `userId` | uuid, FK → `User.id` | Sharer; cascades on user delete |
| `createdAt` | timestamptz | Share time (profile ordering) |

**Integrity**:

- `@@unique([postId, userId])` — at most one share per user per post
- Indexes retained/added: `[userId, createdAt]`, `[postId, createdAt]`

### `Notification` (new)

| Field | Type | Rules |
| --- | --- | --- |
| `id` | uuid | Primary key |
| `recipientId` | uuid, FK → `User.id` | Inbox owner |
| `actorId` | uuid, FK → `User.id` | User who caused the event |
| `type` | enum `NotificationType` | `LIKE`, `COMMENT`, `SHARE`, `FOLLOW` |
| `postId` | uuid?, FK → `Post.id` | Required for LIKE/COMMENT/SHARE; null for FOLLOW |
| `commentId` | uuid?, FK → `PostComment.id` | Optional; set for COMMENT |
| `previewText` | string? | Short comment preview (truncated server-side, e.g. ≤ 140 chars) |
| `readAt` | timestamptz? | Null = unread |
| `createdAt` | timestamptz | Event time |

**Integrity**:

- `recipientId` MUST differ from `actorId` at write time (service rule)
- On post delete: notifications with that `postId` cascade or null safely (prefer cascade delete of related notifications)
- Indexes:
  - `@@index([recipientId, createdAt])` list
  - `@@index([recipientId, readAt, createdAt])` unread filter
  - `@@index([actorId, createdAt])` optional ops

### `NotificationType` (new enum)

`LIKE` | `COMMENT` | `SHARE` | `FOLLOW`

### Unchanged entities (consumed)

- `Post`, `PostLike`, `PostComment`, `Follow`, `User` — interaction sources; visibility rules unchanged (`PUBLIC` / `FOLLOWERS`).

## Derived read models

### `PostDto` (existing projection)

Used by feed, post detail, and as nested original on shares when visible.

### `ProfileShareItem`

```text
{
  shareId: UUID
  sharedAt: ISODateTime
  sharerId: UUID
  available: boolean
  post: PostDto | null          # null when viewer cannot see original
  unavailableReason?: 'NOT_FOUND' | 'FORBIDDEN'
}
```

### `ProfileSharePage`

```text
{
  items: ProfileShareItem[]
  nextCursor: string | null
}
```

### `NotificationActor`

```text
{
  id: UUID
  username: string | null
  displayName: string | null
  avatarUrl: string | null
  isFollowedByMe: boolean
}
```

### `NotificationItem`

```text
{
  id: UUID
  type: LIKE | COMMENT | SHARE | FOLLOW
  createdAt: ISODateTime
  readAt: ISODateTime | null
  actor: NotificationActor
  postId: UUID | null
  commentId: UUID | null
  previewText: string | null
  postThumbnailUrl: string | null
  postTextPreview: string | null
}
```

### `NotificationPage`

```text
{
  items: NotificationItem[]
  nextCursor: string | null
  unreadCount: number           # total unread for recipient (for All/Unread chips)
}
```

## State transitions

### Share (user U, post P)

```text
absent  --POST share (allowed to view P)--> present (count +1, notify author if U ≠ author)
present --POST share--> present (no-op, count unchanged, no new notification)
```

Invalid: not authenticated; cannot view P → no row.

### Notification read state

```text
unread (readAt=null) --mark one / open / mark all--> read (readAt=now)
read --mark again--> read (idempotent)
```

### Notification creation

```text
social action succeeds AND actor ≠ recipient AND (for like/share/follow) row newly created
  --> insert Notification(unread)
```

## Validation rules

- Share: viewer must pass post visibility check before insert.
- Notification create: reject/no-op if `recipientId === actorId`.
- Comment `previewText`: trim + truncate; never store full media.
- List `limit`: default 20, max 50.
- Mark read: only recipient may mutate their notifications.

## Migration notes

1. Add unique on `PostShare(postId, userId)` — dedupe existing duplicates before applying (keep earliest `createdAt` per pair) if seed/dev data may collide.
2. Create `Notification` + enum.
3. Backfill notifications: **not required** for demo; only new interactions after deploy create rows.
