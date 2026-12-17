# Socket.IO Contract: Calls

**Feature**: `007-voice-video-calls`  
**Namespace**: `/chat` (same as messenger)  
**Auth**: Existing chat socket auth (`handshake.auth.token` or Bearer).  
**Delivery**: Server emits to personal room `user:{userId}` via `ChatGateway.emitToUser`.

## Presence helper (server-internal)

| Helper | Behavior |
| --- | --- |
| `isUserConnected(userId)` | `true` if `user:{userId}` has ≥1 connected socket (`fetchSockets`); used before / at start for FR-008 |

Not exposed as a client event. No persistent presence table in this phase.

## Server → Client

| Event | Payload | When |
| --- | --- | --- |
| `call:incoming` | `Call` DTO | Callee after successful start (peer was connected; call is `RINGING`) |
| `call:accepted` | `Call` DTO | Both parties after accept (`CONNECTING`) |
| `call:rejected` | `Call` DTO | Both parties after reject (`REJECTED`) |
| `call:ended` | `Call` DTO | End, miss timeout (`MISSED`), cancel/fail (`FAILED` / `ENDED`), including peer-unavailable terminal if a row was emitted |

Payload shape matches REST `Call` schema in [calls.openapi.yaml](./calls.openapi.yaml) (metadata only; no LiveKit token on socket events).

## Client → Server

None for call lifecycle. Clients use REST:

- `POST /calls`
- `POST /calls/:id/accept|reject|end|connected`
- `GET /calls/:id/token`
- `GET /calls?conversationId=…`

## Notes

- Miss timer (40s) is **server-side**; clients should treat `call:ended` with `status=MISSED` as authoritative.
- If start returns `CALL_PEER_UNAVAILABLE` / `CALL_BUSY` / `CALLS_NOT_CONFIGURED` over REST, callee may receive **no** `call:incoming`.
- Reconnect: clients resync call UI from REST if needed; socket is not sole durability.
