# Data Model: 1-1 Voice & Video Calls

**Feature**: `007-voice-video-calls`  
**Storage**: PostgreSQL (Prisma) source of truth for call metadata. No SQLite call queue. No media/recording blobs.

## Enums

### CallMediaType

| Value | Meaning |
| --- | --- |
| `VOICE` | Audio-only; mic permission; no camera required; immutable for call lifetime |
| `VIDEO` | Audio + video intent at start; camera+mic permissions; camera may be off during CONNECTED without changing type |

### CallStatus

| Value | Meaning |
| --- | --- |
| `RINGING` | Invite created and deliverable; waiting for accept/reject/timeout |
| `CONNECTING` | Callee accepted; parties joining LiveKit |
| `CONNECTED` | At least one party reported LiveKit join (`POST .../connected`) |
| `ENDED` | Graceful hangup after CONNECTING/CONNECTED |
| `REJECTED` | Callee rejected while RINGING |
| `MISSED` | RINGING unanswered for **40 seconds** (invite was deliverable) |
| `FAILED` | Terminal failure: peer unavailable, cancel while ringing, busy outcome when a row is stored, config/runtime failure paths that persist a row |

**Active (busy) statuses**: `RINGING`, `CONNECTING`, `CONNECTED`.

## Entities (PostgreSQL)

### Call

| Field | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| conversationId | UUID FK → Conversation | Must be `DIRECT`; active membership required |
| callerId | UUID FK → User | Must be active member |
| calleeId | UUID FK → User | Other active DIRECT member |
| mediaType | CallMediaType | Set at create; **immutable** |
| status | CallStatus | Default `RINGING` |
| livekitRoomName | String | Unique; `call_{id}` after create |
| startedAt | DateTime? | Set when entering `CONNECTED` |
| endedAt | DateTime? | Set on any terminal status |
| createdAt | DateTime | UTC |
| updatedAt | DateTime | UTC |

**Indexes** (required):
- `(conversationId, createdAt DESC, id DESC)` — per-DM history cursor
- `(callerId, status)` and `(calleeId, status)` — busy / active lookup
- Unique `livekitRoomName`

**Rules**:
- Only `ConversationType.DIRECT` with both parties `leftAt IS NULL`.
- At most one **active** call per user (caller or callee) system-wide.
- `MISSED` only after deliverable `RINGING` lasting 40s.
- Peer with zero Socket.IO connections in `user:{calleeId}` and no reachable push device → `FAILED` / `CALL_PEER_UNAVAILABLE` (no miss timer).
- History list: filter `conversationId` + member authz; cursor pagination limit default 20 max 50.
- No recording fields; no Cloudinary refs; no deepfake fields.

## Relationships

```text
User 1──* Call(caller)
User 1──* Call(callee)
Conversation(DIRECT) 1──* Call
```

## State transitions

```text
[start, peer online, not busy] → RINGING
RINGING + accept → CONNECTING
CONNECTING|RINGING + connected ack → CONNECTED
RINGING + reject → REJECTED
RINGING + 40s timeout → MISSED
RINGING + caller cancel/end → FAILED (or ENDED policy: prefer FAILED if never connected)
CONNECTING|CONNECTED + end → ENDED
[start, peer offline] → FAILED (peer unavailable)
[start, busy] → HTTP CALL_BUSY (no overlapping active row for initiator path)
```

Invalid transitions → `CALL_INVALID_STATE`.

## Validation summary

| Rule | Source |
| --- | --- |
| DIRECT only | FR-001 |
| Short-lived LiveKit JWT (15m) + refresh | FR-002 / research |
| 40s miss | FR-003 / clarify |
| Media type immutable; video mute/camera toggle client-side | FR-004 |
| Metadata only; history by conversationId + cursor | FR-005 |
| Socket notify on `/chat` | FR-006 |
| LiveKit all-or-nothing | FR-007 |
| Peer unavailable fail-fast | FR-008 |
| One active call per user | FR-009 |

## Offline / client cache

Calls are **online-only**. Clients MAY cache last-fetched history pages in memory for the open screen; durable offline compose/queue is **not** required for Call (unlike Message).
