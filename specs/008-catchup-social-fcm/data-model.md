# Data Model: Close Social Gaps, Confirm Offline Chat, Real Push

**Feature**: `008-catchup-social-fcm` | **Date**: 2026-12-06  
**Source of truth (server)**: PostgreSQL via Prisma  
**Local (device)**: SQLite (extend messenger DB)

---

## 1. Server entities

### 1.1 Post (extend)

| Field | Type | Notes |
| --- | --- | --- |
| id | UUID | Existing PK |
| authorId | UUID | FK User |
| clientPostId | UUID (nullable→required on new creates) | **New**. Client-generated; unique with author |
| text | String | May be `""` if media present; reject if empty and no media |
| visibility | PUBLIC \| FOLLOWERS | Default PUBLIC |
| engagementBoost* | Int | Existing |
| createdAt / updatedAt | timestamptz | Existing |

**Constraints**:
- `@@unique([authorId, clientPostId])` where `clientPostId` is set (Prisma: unique on pair; app requires clientPostId on create going forward).
- Visibility evaluated at read time against follow graph.

**Validation**:
- Create: `(text trimmed length ≥ 1) OR (media.length ≥ 1)`; text max 1000.
- Edit: text + visibility only; cannot change media set.
- Video media: `durationSeconds` present and `≤ 30`.

**Lifecycle**: created → (optional local pending) → server confirmed; updated (text/visibility); deleted (hard delete cascades media/likes/comments/shares per existing FKs).

### 1.2 PostMedia (extend)

| Field | Type | Notes |
| --- | --- | --- |
| id | UUID | Existing |
| postId | UUID | Existing |
| mediaType | IMAGE \| VIDEO | Existing |
| url | String | Remote URL after upload |
| durationSeconds | Float? | **New**; required for VIDEO; null for IMAGE |
| createdAt | timestamptz | Existing |

**Validation**: VIDEO ⇒ `durationSeconds != null && durationSeconds ≤ 30`; else `VIDEO_DURATION_EXCEEDED` or `VIDEO_DURATION_MISSING`.

### 1.3 PostComment (extend)

| Field | Type | Notes |
| --- | --- | --- |
| id | UUID | Existing |
| postId / userId / parentId | UUID | Existing |
| content | String | Non-empty on create/edit |
| createdAt | timestamptz | Existing |
| updatedAt | timestamptz | **New** (`@updatedAt`) |

**Lifecycle**: create → edit (author) → delete (author, hard). Access gated by post visibility for actor.

### 1.4 DevicePushToken (new)

| Field | Type | Notes |
| --- | --- | --- |
| id | UUID | PK |
| userId | UUID | FK User, onDelete Cascade |
| token | String | Expo push token or native token (one scheme per research) |
| platform | ANDROID \| IOS | |
| createdAt / updatedAt | timestamptz | |

**Constraints**:
- `@@unique([token])`
- `@@index([userId])`
- Register upserts by token (rebind to current user if device switches accounts).
- Logout revokes token(s) for that user-device binding.

### 1.5 Unchanged (referenced)

- `PostLike`, `PostShare`, `Notification` (in-app) — push is a side effect; no preference columns this feature.
- `Message`, `Conversation`, `ConversationMember` — Phase 11 confirmation; message create triggers push.

---

## 2. Local SQLite entities (mobile)

### 2.1 local_post (new)

| Field | Notes |
| --- | --- |
| clientPostId | PK (client UUID) |
| userId | Account partition |
| serverPostId | Nullable until synced |
| text | |
| visibility | PUBLIC \| FOLLOWERS |
| status | queued \| sending \| sent \| failed |
| lastError | Nullable |
| createdAt / updatedAt | ISO strings |
| deletedLocally | Bool — pending delete |

### 2.2 local_post_media (new)

| Field | Notes |
| --- | --- |
| id | Local id |
| clientPostId | FK |
| mediaType | IMAGE \| VIDEO |
| localUri | File path until upload done |
| remoteUrl | Nullable |
| durationSeconds | Nullable / required for video |

### 2.3 sync_queue (extend)

Existing columns (`id`, `userId`, `opType`, `payloadJson`, `status`, `attempts`, `nextAttemptAt`, `createdAt`).

**New opType values**:
- `POST_CREATE`
- `POST_UPDATE`
- `POST_DELETE`
- (retain) `MESSAGE_SEND` | `MESSAGE_RETRY`

**Rules**: per-user partition; exponential backoff; preserve create order per author; do not delete pending on logout; never show another account’s rows.

---

## 3. Relationships

```text
User 1──* Post
Post 1──* PostMedia
Post 1──* PostComment
User 1──* PostComment
User 1──* DevicePushToken
PostComment *──? PostComment (parent/replies)
```

---

## 4. State transitions

### Post sync (author device)

```text
compose → queued → sending → sent
                      ↓
                   failed → (manual retry) → sending
```

Offline edit of server-backed: local apply → enqueue UPDATE → sending → sent / failed.  
Offline delete: hide locally → enqueue DELETE → confirm / failed.

### Device push token

```text
permission granted → token obtained → registered (active)
logout / revoke → deleted/inactive (no further sends)
token rotation → upsert new; old revoked
```

---

## 5. Migration notes

1. Add `Post.clientPostId` (optional on old rows) + unique `(authorId, clientPostId)`.
2. Add `PostMedia.durationSeconds`.
3. Add `PostComment.updatedAt` (backfill `createdAt`).
4. Create `DevicePushToken` + enum `PushPlatform`.
5. Mobile: SQLite version migration for `local_post`, `local_post_media`, extended `opType` check if constrained.
