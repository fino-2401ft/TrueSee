# Phase 14 implement notes (2026-12-06)

## Quickstart A–G (T044)

Automated coverage: `TrueSeeBE` unit `calls.service.spec.ts` + integration `calls-*.spec.ts` (codes, 20s miss, peer unavailable, busy, history `conversationId`, voice/video anchors).

| Scenario | Status | Notes |
| --- | --- | --- |
| A Video happy path | Manual pending | Needs LiveKit env + two-device dev client |
| B Voice | Manual pending | Same; FE voice mode already no upgrade control |
| C Reject / miss@20s | Code ready | Server timer `CALL_RING_TIMEOUT_MS = 20000`; unit-tested |
| D LiveKit unset | Code ready | `CALLS_NOT_CONFIGURED` |
| E Peer unavailable | Code ready | `isUserConnected` + `CALL_PEER_UNAVAILABLE` |
| F Busy | Code ready | Per-user active lookup |
| G Per-DM history | Code ready | Required `conversationId`; global Calls link removed |

Owner should run A/B on devices when LiveKit credentials are available.
