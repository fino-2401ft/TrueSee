# Socket.IO Contract: Chat

**Feature**: `006-messenger-group-chat`  
**Transport**: Socket.IO over the Nest HTTP server (same origin / configured API host).  
**Auth**: Client connects with access token (`auth.token` or `Authorization` handshake). Reject unauthenticated sockets.

## Namespace

Default `/` or dedicated `/chat` — pick one at implement and keep mobile aligned. Prefer `/chat` to isolate from future sockets.

## Rooms

| Room | Join condition |
| --- | --- |
| `user:{userId}` | Auto on connect (for list bumps / personal events) |
| `conversation:{conversationId}` | Active member only; join on open thread; leave on unmount |

Server MUST verify membership before `join`.

## Client → Server

| Event | Payload | Behavior |
| --- | --- | --- |
| `conversation:join` | `{ conversationId }` | Join room if member. Does not mark the chat read (a socket also joins again after a lost connection); the client calls REST `/read` |
| `conversation:leave` | `{ conversationId }` | Leave room |
| `message:send` | Same fields as REST `SendMessageRequest` + `conversationId` | Persist; emit `message:sent` to sender; `message:new` to room; **MUST** also be achievable via REST |
| `message:delivered` | `{ messageId }` | Upsert delivery receipt; notify sender (`message:receipt`) |
| `typing:start` / `typing:stop` | `{ conversationId }` | Optional; broadcast to room excluding sender |

## Server → Client

| Event | Payload | When |
| --- | --- | --- |
| `message:new` | `Message` DTO | New message in a joined conversation (or push list preview via `user:` room) |
| `message:sent` | `Message` DTO | Ack to sender after persist (maps UI **sent**) |
| `message:receipt` | `{ messageId, conversationId, type: "delivered"\|"read", userId, at, readSummary? }` | Delivery/read updates for senders |
| `conversation:read` | `{ conversationId, readAt }` | To the `user:` room of the member who read something new, so their other device updates its unread count |
| `conversation:updated` | `ConversationSummary` fragment | Title/members/lastMessage/unread changes |
| `error` | `{ code, message, clientMessageId? }` | Send/join failures |

## Mapping to UI statuses

| UI | Trigger |
| --- | --- |
| sending | Local only (before ack) |
| sent | `message:sent` or REST 201/200 |
| delivered | `message:receipt` type delivered from ≥1 other member |
| read | Direct: peer read receipt / open; Group: `readSummary` with N of M |
| failed | `error` permanent or sync_queue exhausted |

## Guarantees

- At-least-once delivery of events; clients dedupe by `message.id` / `clientMessageId`.
- After reconnect: REST `GET /messages/sync` + re-join open conversation; flush SQLite `sync_queue` before relying on socket-only send.
- Server does not treat disconnect as “read”.
