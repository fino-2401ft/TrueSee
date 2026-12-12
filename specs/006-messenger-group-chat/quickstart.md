# Quickstart: Messenger (Direct + Group Chat)

Validate `006-messenger-group-chat` end-to-end against [spec.md](./spec.md), [data-model.md](./data-model.md), and [contracts/](./contracts/).

## Prerequisites

- Node 22+, PostgreSQL for `TrueSeeBE`, Expo dev-client on Android (or emulator).
- At least **three** test users with passwords (A, B, C).
- Follow edges: A↔B at least one direction; A–C and B–C as needed for group picks.
- API base URL reachable from the device; JWT auth working (existing login).

## Setup

```powershell
# Backend
cd TrueSeeBE
npm install
npx prisma migrate deploy
npm run start:dev

# Mobile (separate terminal)
cd TrueSeeFE
npx expo install socket.io-client expo-sqlite @react-native-community/netinfo
# (versions pinned during implement)
npm start
# rebuild/install native binary if sqlite/netinfo require it
```

Seed or manually create users A/B/C and follows before UI checks.

## API smoke (optional curl / REST client)

1. Login as A → token.
2. `POST /api/v1/conversations` `{ "type":"DIRECT", "peerUserId":"<B>" }` → 201/200; repeat → same id.
3. `POST .../conversations/{id}/messages` with `clientMessageId` + TEXT → 201; repeat same id → 200 same message.
4. Login B → `GET .../messages` sees A’s message; `POST /conversations/{id}/read` → A’s read summary updates.
5. `POST /conversations` GROUP with title + memberIds [B,C] → 201; with only [B] → 400 `GROUP_MIN_MEMBERS`.
6. Video send with `durationSeconds: 31` → 400 `VIDEO_DURATION_EXCEEDED`.

Contracts: [conversations-messages.openapi.yaml](./contracts/conversations-messages.openapi.yaml), [socket-chat-events.md](./contracts/socket-chat-events.md).

## Device walkthrough (demo checklist)

| # | Steps | Expected |
| --- | --- | --- |
| 1 | A opens Messages tab | List chrome + search; empty or seeded rows ([mobile-messenger-screens.md](./contracts/mobile-messenger-screens.md)) |
| 2 | A starts DM with B (eligible) | Thread opens; duplicate start reuses same conversation |
| 3 | A tries DM with user with no follow edge | Not offered or clear denial |
| 4 | A sends text while B has thread open | B sees within ~3s without refresh (SC-001); A: sending→sent→delivered→read as B opens |
| 5 | A sends image; A attempts &gt;30s video | Image appears; video rejected (SC-004) |
| 6 | A creates group A+B+C; each sends text | All three receive (SC-002); A sees Read by N of M |
| 7 | Create group with only 2 people | Blocked with clear reason (SC-003) |
| 8 | A offline: send text; force-stop; reopen offline; go online | Pending survives; peer gets **exactly one** copy (SC-005) |
| 9 | Call/video icons | No call started |
| 10 | List ↔ thread back; unread clears on open | Matches FR-002 / FR-016 |

## Automated tests (after implement)

```powershell
cd TrueSeeBE
npm test -- conversations messages
# or project’s jest path filters for Conversations/Messages modules
```

Mobile: RNTL smoke for list empty/search chrome if present; manual offline remains authoritative for SC-005.

## Done when

- SC-001–SC-007 checklist items pass on the demo environment.
- No duplicate messages on retry; membership authz holds; offline queue partitioned per user.
