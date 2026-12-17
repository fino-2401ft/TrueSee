# Mobile UI Contract: Calls

**Feature**: `007-voice-video-calls`  
**App**: `TrueSeeFE` (Expo Router, Clean Architecture)

## Entry points

| Surface | Behavior |
| --- | --- |
| Direct chat header | Voice + video actions (DIRECT only). Start call → navigate to in-call route with token/url/media/peer. |
| Incoming overlay | Global host while signed in; on `call:incoming` show accept/reject; accept → in-call route. |
| Per-DM call history | Opened from the 1-1 thread (menu/button). Lists that conversation’s calls only. **No global Calls tab.** |

## Screens / hosts

### CallScreen (`app/(app)/call/[id]`)

- LiveKit room connect with server URL + JWT from start/accept/token.
- Voice: local audio; no camera publish; mute + end.
- Video: local/remote video; mute; camera off/on; end. **No upgrade-from-voice control.**
- On successful join → `POST /calls/:id/connected`.
- On end → `POST /calls/:id/end`; leave room; dismiss.
- Permission denial → clear error; no crash.

### IncomingCallHost

- Listens `call:incoming|accepted|rejected|ended`.
- Accept / reject via REST; ignore events for other users’ calls.
- Busy local UI: if already in CallScreen, do not interrupt (server also enforces busy).

### Call history (per conversation)

- Route/sheet scoped by `conversationId` of the open DM.
- Loads `GET /calls?conversationId=&cursor=&limit=`.
- Rows: peer, media type, time, status (`RINGING` unlikely in history; show terminal + any in-progress if returned).
- Pagination via `nextCursor`; default first page only required for SC-007.

## Error mapping (branch on `code`)

| Code | UX |
| --- | --- |
| `CALLS_NOT_CONFIGURED` | Clear config/unavailable message; no crash |
| `CALL_PEER_UNAVAILABLE` | Peer unavailable; no 20s wait |
| `CALL_BUSY` | Already in a call / peer busy |
| `CALL_NOT_DIRECT` | Hide/disable call actions on groups |
| `CALL_INVALID_STATE` | Dismiss stale incoming UI |
| Permission denied (OS) | Local message; allow retry |

## Non-goals (UI)

- Group call UI, recording, FCM incoming when app killed, global call log tab, mid-call voice↔video type switch.
