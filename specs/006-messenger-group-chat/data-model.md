# Data Model: Messenger (Direct + Group Chat)

**Feature**: `006-messenger-group-chat`  
**Storage**: PostgreSQL (Prisma) source of truth; SQLite client cache + `sync_queue` (see Offline).

## Enums

### ConversationType

| Value | Meaning |
| --- | --- |
| `DIRECT` | Exactly 2 members; unique per unordered user pair |
| `GROUP` | ≥3 members including creator at create time |

### ConversationMemberRole

| Value | Meaning |
| --- | --- |
| `OWNER` | Group only; one owner; can transfer / manage members |
| `ADMIN` | Optional future; MVP may map manage rights to OWNER only |
| `MEMBER` | Default participant |

*MVP*: Direct members are both `MEMBER`. Groups: one `OWNER`, rest `MEMBER`. Admin invite/remove can be OWNER-only unless product expands.

### MessageKind

| Value | Meaning |
| --- | --- |
| `TEXT` | Body text required (non-empty trimmed) |
| `IMAGE` | ≥1 media image |
| `VIDEO` | Exactly one video; duration ≤30s |

### SyncOpType (client)

| Value | Meaning |
| --- | --- |
| `MESSAGE_SEND` | Outbound create message |
| `MESSAGE_RETRY` | User-initiated retry of failed send (same or new clientMessageId per rules) |

## Entities (PostgreSQL)

### Conversation

| Field | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| type | ConversationType | |
| title | String? | Required for GROUP (display name); null for DIRECT |
| directKey | String? | Unique; `"minUserId:maxUserId"` when DIRECT; null for GROUP |
| createdById | UUID FK → User | |
| createdAt | DateTime | |
| updatedAt | DateTime | Bumped on new message |

**Rules**:
- DIRECT: `directKey` set; exactly two `ConversationMember` rows; create allowed only if follow edge either way between the two users.
- GROUP: `title` non-empty; ≥3 members at create including `createdById` as OWNER.

### ConversationMember

| Field | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| conversationId | UUID FK | |
| userId | UUID FK | |
| role | ConversationMemberRole | |
| joinedAt | DateTime | |
| leftAt | DateTime? | Soft leave; null = active |
| lastReadAt | DateTime? | Watermark for unread; advanced on open |
| lastDeliveredAt | DateTime? | Optional watermark for delivery aggregation |

**Constraints**: Unique `(conversationId, userId)`. Active membership = `leftAt IS NULL`.

**Rules**:
- Only active members may list history, send, or join socket room.
- Owner leave: must transfer OWNER to another active member first (FR-006).
- Non-owner leave: set `leftAt`; messages remain for history of remaining members.

### Message

| Field | Type | Notes |
| --- | --- | --- |
| id | UUID PK | Server id |
| conversationId | UUID FK | |
| senderId | UUID FK → User | Must be active member |
| clientMessageId | String | Client UUID; unique with senderId |
| kind | MessageKind | |
| body | String? | TEXT required; caption optional for media |
| createdAt | DateTime | Server time |
| updatedAt | DateTime | |

**Constraints**: Unique `(senderId, clientMessageId)`.

**Indexes**: `(conversationId, createdAt DESC)` for history; `(conversationId, id)` for cursor sync.

### MessageMedia

| Field | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| messageId | UUID FK | |
| cloudinaryPublicId | String | |
| secureUrl | String | |
| resourceType | `image` \| `video` | |
| width / height | Int? | |
| durationSeconds | Float? | Required for video; ≤30 |
| sortOrder | Int | |

### MessageDeliveryReceipt

| Field | Type | Notes |
| --- | --- | --- |
| messageId | UUID FK | |
| userId | UUID FK | Recipient who got the message on a device |
| deliveredAt | DateTime | |

**Constraints**: Unique `(messageId, userId)`.

**Semantics**: Written when recipient’s client acks `message:new` (or pulls via sync and acks). Sender UI **delivered** when at least one other member has a delivery receipt (1:1 = peer).

### MessageReadReceipt

| Field | Type | Notes |
| --- | --- | --- |
| messageId | UUID FK | |
| userId | UUID FK | |
| readAt | DateTime | |

**Constraints**: Unique `(messageId, userId)`.

**Semantics**: On conversation open, for all messages in conversation where `senderId ≠ viewer` and `createdAt ≤ now` (or up to latest), upsert read receipts + set `ConversationMember.lastReadAt`. Group UI: count distinct readers excluding sender among active members at read time (“Read by N of M”).

## Relationships

```text
User 1──* ConversationMember *──1 Conversation 1──* Message 1──* MessageMedia
Message 1──* MessageDeliveryReceipt
Message 1──* MessageReadReceipt
User 1──* Message (as sender)
Follow (existing) gates DIRECT Conversation create
```

## State transitions

### Outbound message (client + server)

```text
[local enqueue] sending
       │ REST/socket accept + persist
       ▼
     sent  ──────────────────────────────► failed (4xx permanent / retries exhausted)
       │ peer ack delivery
       ▼
  delivered
       │ peer(s) open / mark-read
       ▼
     read   (1:1: peer; group: show N of M via MessageReadReceipt)
```

### Membership

```text
active (leftAt null) ──leave──► left (leftAt set)
OWNER ──transfer──► MEMBER (other user becomes OWNER)
```

## Unread derivation

For member M in conversation C:

- Unread count ≈ number of messages in C with `createdAt > M.lastReadAt` (or all if null) and `senderId ≠ M.userId` and sender still relevant.
- List preview: last message body/kind + unread badge.

## Validation rules (server)

| Rule | Error |
| --- | --- |
| Not authenticated | 401 |
| Not active member | 403 `NOT_CONVERSATION_MEMBER` |
| Direct create without follow edge | 403 `DIRECT_REQUIRES_FOLLOW` |
| Direct pair already exists | 200 return existing OR 409 — prefer return existing |
| Group &lt; 3 members at create | 400 `GROUP_MIN_MEMBERS` |
| Empty text body | 400 |
| Video duration &gt; 30s | 400 `VIDEO_DURATION_EXCEEDED` |
| Duplicate clientMessageId | return existing message |
| Owner leave without transfer | 400 `OWNER_TRANSFER_REQUIRED` |
| Add/remove members when offline (client) | blocked client-side; server still authz online |

## Offline (SQLite) — logical schema

### local_conversation / local_message

Mirror subset of server fields for cache; `syncStatus` on messages: `sending|sent|delivered|read|failed`.

### sync_queue

| Field | Notes |
| --- | --- |
| id | local PK |
| userId | partition |
| opType | `MESSAGE_SEND` |
| payloadJson | conversationId, clientMessageId, kind, body, media refs |
| status | pending \| in_flight \| failed |
| attempts | int |
| nextAttemptAt | |
| createdAt | |

Flush order: FIFO per conversation recommended; global FIFO acceptable for MVP.

## Existing entities touched

- **User**: display fields on member/message DTOs (username, displayName, avatarUrl).
- **Follow**: eligibility check for DIRECT create/search.
- **Upload / Cloudinary**: chat media signatures.
