# Feature Specification: 1-1 Voice & Video Calls

**Feature Branch**: `007-voice-video-calls`  
**Created**: 2026-12-05  
**Status**: Active  
**Input**: Owner request to implement call/video; PRD Phase 14 FR-CALL-01–03; constitution LiveKit-only.

**Owner direction**: Deliver 1-1 voice and video calling from direct chat headers using LiveKit + WebRTC, with call lifecycle signaling and call-history metadata. Group calls and call recording are out of scope. Phase 11 offline chat is treated as owner-accepted for the Phase 14 gate (messenger feature 006 completed offline queue).

**Out of scope**: Group calls, deepfake on call streams, Cloudinary for media streams, web client.

## Clarifications

### Session 2026-12-06

- Q: How long should an unanswered incoming call ring before it becomes `MISSED`? → A: 20 seconds (changed to 40 seconds on 2026-12-18, see below)
- Q: When the callee is not connected to Socket.IO (app killed, offline, or no realtime session), what should happen after the caller starts a call? → A: Fail immediately as `FAILED` with a clear “peer unavailable” message; no prolonged ring
- Q: What should happen if a user is already in an active call and someone else calls them, or they try to start another call? → A: One active call per user; block starting another; inbound while busy ends as `FAILED` (busy) without interrupting the current call
- Q: Where should members open call history, and how much of it should the first screen show? → A: Per-conversation history in the 1-1 chat only; first page of that DM’s recent calls (cursor-paginated)
- Q: After a call is connected, may participants switch between voice-only and video (camera on/off as a mode change), or is the media type fixed at start? → A: Type fixed at start; during a video call, camera may be turned off/on and mic muted; no voice→video upgrade mid-call

### Change 2026-12-18

- Incoming and missed calls are pushed through FCM, so a call can ring while the app is closed.
- The ring time is 40 seconds instead of 20, because a push may need several seconds to wake the app.

## User Scenarios & Testing

### User Story 1 - Start a video call from a 1-1 chat (Priority: P1)

In a direct conversation, a member taps video; the peer receives an incoming call UI; on accept both see local/remote video; either can mute, turn camera off/on, or end. Call type remains video for the session (no switch to a voice-only call type).

**Independent Test**: Two demo accounts in a DM; A video-calls B; B accepts; both see streams; end leaves history.

### User Story 2 - Start a voice call (Priority: P1)

Same flow without camera video required; mic mute/end work. Call type stays voice for the whole session (no mid-call upgrade to video).

### User Story 3 - Reject / miss / fail (Priority: P1)

Callee rejects or does not answer within 40 seconds of ringing; caller sees the call end as missed; history records `MISSED` or `REJECTED` as applicable. If the callee has no active Socket.IO session and no reachable push device when the invite would be delivered, the call MUST fail immediately as `FAILED` with a clear “peer unavailable” message (no 20-second ring). Permission denial shows clear error without crashing.

### User Story 4 - Call history (Priority: P2)

In a direct conversation, a member can open that chat’s call history and see recent calls for that DM only (peer, type, time, status) without media files. The first view loads one cursor-paginated page; there is no global Calls tab in this phase.

**Independent Test**: After several calls in one DM, open that chat’s history and see those entries; another DM’s calls do not appear.

## Requirements

- **FR-001**: Only DIRECT conversation members may start/accept calls with each other.
- **FR-002**: Backend issues short-lived LiveKit room tokens after authz.
- **FR-003**: States: `RINGING` → `CONNECTING` → `CONNECTED` → `ENDED` | `FAILED` | `REJECTED` | `MISSED`. An unanswered `RINGING` call MUST transition to `MISSED` after 40 seconds.
- **FR-004**: Voice and video media types are fixed at call start (no mid-call voice↔video upgrade/downgrade of call type). Video calls request camera+mic permissions; during a connected video call, participants MAY mute the mic and turn the camera off/on. Voice calls do not require camera.
- **FR-005**: Persist call metadata only (caller, callee, type, timestamps, status, conversationId). Call history UI and list API MUST be scoped to a single DIRECT `conversationId` (no global Calls screen this phase) and MUST use cursor pagination for the first page and subsequent pages.
- **FR-006**: Realtime invite/accept/reject/end via Socket.IO (same chat namespace or dedicated events).
- **FR-007**: No group calls; no recording; LiveKit required when configured; clear error if not configured.
- **FR-008**: If the callee has no active Socket.IO connection and no device that a push can reach when a call is started, the system MUST NOT enter a prolonged `RINGING` wait; it MUST end as `FAILED` immediately and show the caller a clear “peer unavailable” message. `MISSED` applies only when the invite was deliverable and unanswered for 20 seconds.
- **FR-009**: A user MAY have at most one active call (`RINGING`, `CONNECTING`, or `CONNECTED`) at a time. Starting another call while busy MUST be blocked with a clear error. An inbound call while the callee is busy MUST end as `FAILED` (busy) for the new call without interrupting the current call.

## Success Criteria

- **SC-001**: Two online accounts complete a video call accept→connect→end walkthrough when LiveKit env is set.
- **SC-002**: Voice call completes without requiring camera; a voice call cannot be upgraded to video mid-call. A video call allows mute and camera off/on without changing recorded call type.
- **SC-003**: Reject is recorded as `REJECTED`; no answer within 40 seconds (after a deliverable invite) is recorded as `MISSED` in history.
- **SC-004**: Without LiveKit env, start call returns a clear configuration error (no crash).
- **SC-005**: Starting a call when the peer has no Socket.IO session and no reachable push device ends as `FAILED` with a “peer unavailable” style message without waiting the full ring timeout.
- **SC-006**: A second outbound start while already in a call is blocked; a second inbound while busy becomes `FAILED` (busy) and does not end the active call.
- **SC-007**: From a 1-1 chat, a member can open that conversation’s call history and see a cursor-paginated first page of metadata-only entries for that DM only.


## Edge Cases

- Ring timeout: if the callee neither accepts nor rejects within 40 seconds of `RINGING`, the call MUST become `MISSED` for both sides’ history.
- Peer unavailable: if the callee is not connected to Socket.IO at start, the call MUST become `FAILED` immediately with a clear unavailable message; it MUST NOT be recorded as `MISSED`.
- Busy: if either party already has an active call, a new outbound start is blocked; a new inbound ends as `FAILED` (busy) without interrupting the existing call.
- Media controls: turning camera off on a video call MUST NOT rewrite history type to voice; starting as voice MUST NOT expose a mid-call “upgrade to video” action.


