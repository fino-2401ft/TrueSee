# Feature Specification: Web Client

**Feature Branch**: `feat/web-client` | **Created**: 2026-12-21 | **Status**: In progress

**Roadmap Phase**: 17 (web client)

**PRD coverage**: sections 1.1, 3, 13 and 14 (Phase 17), prd.md 1.4.

## Goal

A signed-in member uses TrueSee in a desktop or mobile browser with the same account as on the
phone, and both stay in sync.

## Owner decisions (2026-12-21)

- One code base: Expo Web from `TrueSeeFE`. No separate web project.
- One phone session and one web session per account at the same time.
- The NestJS server also serves the web files, so the page and the API share one origin. Changed
  2026-12-22: the web files go to Vercel, which passes `/api` on to the server.
- Google Chrome is the browser to check (2026-12-22); alerts are only needed while the page is open.
- Steps 1–4 come first, then the deepfake check, calls and deployment.

## User stories

1. **Open the web app (P1).** The browser shows sign-in and sign-up; the Android app still builds.
2. **Stay signed in on both (P1).** Signing in on the web does not sign the phone out, and the
   other way round. A second browser replaces the first browser only.
3. **Use the social features (P1).** Feed, recommendations, posts, comments, profiles, search,
   notifications and stories, including photo and video uploads, with a layout for wide screens.
4. **Chat in sync (P1).** Messages, unread counts and read state match on both devices. A message
   written offline is sent once when the connection returns, also with several tabs open.
5. **Call (P2).** 1-1 voice and video between web and phone. Answering or declining on one device
   stops the ringing on the other.
6. **Check a video (P2).** The Small model runs in the browser; the clip is not uploaded.

## Requirements

- **FR-001** The web app and the mobile app MUST build from the same source.
- **FR-002** Sign-in MUST only replace the earlier session of the same client type.
- **FR-003** Signing in or out on the web MUST NOT remove the phone's push token.
- **FR-004** In the browser the refresh token MUST be an HttpOnly, Secure, SameSite cookie and the
  access token MUST stay in memory. Cookie-authenticated requests MUST be protected from CSRF.
- **FR-005** Cross-origin access MUST be limited to an explicit list of origins, for REST and
  Socket.IO.
- **FR-006** Posts and messages MUST be stored in IndexedDB before the UI confirms them, separated
  per account, and sent by the existing sync engine with the same idempotency keys.
- **FR-007** Only one tab at a time may drain the queue or refresh the session.
- **FR-008** Reading a conversation MUST update unread state on the member's other device.
- **FR-009** A feature without a browser version MUST say so; it MUST NOT show fake results.
- **FR-010** Browser deepfake scores MUST be compared with the mobile pipeline on the same clips
  before release; thresholds are recalibrated if verdicts differ.

## Success criteria

- **SC-001** Both builds succeed from one commit in CI.
- **SC-002** Phone and web stay signed in together through at least one token refresh.
- **SC-003** An offline message appears exactly once on both devices after reconnecting.
- **SC-004** The main flows work in current Google Chrome.

## Out of scope

Web admin, public pages without sign-in, search engine pages, pushes to a closed browser, group
calls, the Large server model, and syncing deepfake history between devices.
