# Quickstart: Voice & Video Calls

**Feature**: `007-voice-video-calls`  
**Goal**: Validate SC-001–SC-007 against the clarified spec without implementing from this doc.

## Prerequisites

- API + Postgres running; messenger DIRECT chat between two demo accounts works (feature 006).
- Expo **development build** (not Expo Go) after LiveKit / WebRTC config plugins.
- Contracts: [calls.openapi.yaml](./contracts/calls.openapi.yaml), [socket-call-events.md](./contracts/socket-call-events.md), [data-model.md](./data-model.md).

## LiveKit configuration

Set **all three** on the API (or leave **all unset** to exercise SC-004):

```text
LIVEKIT_URL=wss://…          # or http(s) URL per LiveKit project
LIVEKIT_API_KEY=…
LIVEKIT_API_SECRET=…
```

Boot must fail if only a subset is set (same pattern as Cloudinary).

## Database

Apply Prisma migration that adds `Call` / `CallMediaType` / `CallStatus` (e.g. `calls_phase14`). Confirm indexes for conversation history and busy lookups per [data-model.md](./data-model.md).

## Manual walkthroughs

### A. Video call happy path (SC-001)

1. Two devices/emulators, accounts A and B, open the same DIRECT thread; both have Socket.IO connected.
2. A taps **video** → B sees incoming UI within ~2s.
3. B accepts → both join LiveKit; local/remote video; mute and camera off/on work; type stays VIDEO.
4. Either ends → history for that DM shows `ENDED` (or equivalent terminal) with VIDEO.

### B. Voice call (SC-002)

1. A starts **voice** → B accepts.
2. Audio works without camera permission success requirement; no “upgrade to video” control.
3. End → history type VOICE.

### C. Reject and miss (SC-003)

1. A calls B; B **rejects** → both see `REJECTED` in that DM’s history.
2. A calls B again; B does not answer → after **20 seconds** status `MISSED` (not earlier).

### D. LiveKit unset (SC-004)

1. Clear all LiveKit env; restart API.
2. A taps call → clear `CALLS_NOT_CONFIGURED` style error; app does not crash.

### E. Peer unavailable (SC-005)

1. B force-stops app / disconnects socket (no `/chat` session).
2. A starts call → immediate peer-unavailable / `FAILED` path; **no** 20s ring wait; not recorded as `MISSED`.

### F. Busy (SC-006)

1. A and B connected in a call.
2. A (or C) attempts another start involving a busy user → `CALL_BUSY` / blocked; active call uninterrupted.

### G. Per-DM history (SC-007)

1. Generate calls in DM1 and DM2.
2. Open history from DM1 → only DM1 rows; first page cursor-paginated; no global Calls tab required.

## Automated checks (implement phase)

- Integration: DIRECT authz, busy, peer-unavailable, 20s miss timer (fake timers), history requires `conversationId`, token issuance when configured.
- Client: error-code branching for config / busy / unavailable.

## Expected outcomes

| Check | Pass signal |
| --- | --- |
| SC-001 | Connected video → end with history |
| SC-002 | Voice without camera upgrade |
| SC-003 | REJECTED + MISSED@20s |
| SC-004 | Config error, no crash |
| SC-005 | Fail fast when peer offline |
| SC-006 | Busy blocked |
| SC-007 | Per-conversation cursor page |
