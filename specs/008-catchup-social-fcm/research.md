# Research: Close Social Gaps, Confirm Offline Chat, Real Push

**Feature**: `008-catchup-social-fcm` | **Date**: 2026-12-06

All Technical Context unknowns for this feature are resolved below. No open `NEEDS CLARIFICATION` items remain for planning.

---

## 1. Post edit scope (text/visibility vs media)

**Decision**: Edit supports **text and visibility only**; no replace/remove of image/video on edit (clarified Session 2026-12-06).

**Rationale**: Matches FR-001/FR-001a; avoids complex media lifecycle on PATCH (Cloudinary orphan/replace races) in a catch-up slice.

**Alternatives considered**:
- Full media replace on edit — rejected (scope, clarified out).
- Media edits only while pending local — rejected (clarified A = never via edit).

---

## 2. Media-only posts and `Post.text`

**Decision**: Allow empty text when ≥1 media item exists; reject when both text is empty and media is absent. Persist text as `String` with empty string `""` allowed under that rule (avoid nullable migration churn).

**Rationale**: Clarified Option A; empty string keeps existing non-null column and FE projections simple.

**Alternatives considered**:
- `text String?` nullable — workable but forces null checks everywhere for little gain.
- Require text always — rejected by clarification.

---

## 3. Video posts + uploads

**Decision**:
- Extend upload signatures so post video uses Cloudinary **video** resource (mirror chat: either `purpose: post_media` + `resourceType` or dedicated `post_video`). Prefer **`post_media` with explicit `resourceType: image | video`** (or `post_video` purpose) — implement chooses one; contract documents `post_video` purpose for clarity alongside existing `post_media` image.
- Require `durationSeconds` on VIDEO media at post create; reject missing or `> 30` with `VIDEO_DURATION_EXCEEDED`.
- Store `durationSeconds` on `PostMedia` for videos.
- FE: enable video picking in compose; read duration before queue/create; reject early.

**Rationale**: Chat already proved Cloudinary video + duration gate; reuse error code and validation style (Constitution IX / PRD).

**Alternatives considered**:
- Reuse chat folder for post videos — rejected (wrong lifecycle/ACL folder).
- Client-only duration check — rejected (Constitution: client + server).

---

## 4. Offline post sync architecture

**Decision**: Extend the **existing** messenger SQLite DB and `sync_queue` (same engine family) with:
- `local_post` (+ local media path table or columns)
- Op types: `POST_CREATE`, `POST_UPDATE`, `POST_DELETE` (and retry variants as needed)
- Shared flush on NetInfo / app foreground / launch (concurrency cap ≤ 3)
- Server: require `clientPostId` on create; `@@unique([authorId, clientPostId])`; create returns existing row on conflict

**Rationale**: Constitution II/IV — single Sync Engine; messenger already has SQLite + queue + NetInfo flush (`messengerSync` / `sqliteMessengerStore`).

**Alternatives considered**:
- Separate post-only sync service — violates “one sync engine”.
- Online-only posts in this catch-up — fails Phase 8 / SC-003.
- Batch `POST /posts/sync` only — optional later; per-create idempotent REST is enough for v1 (PRD allows batch as optional).

---

## 5. Offline edit/delete of server-backed posts

**Decision**: Support offline PATCH/DELETE via queue (FR-004): optimistic local update; enqueue `POST_UPDATE` / `POST_DELETE`; on 404/gone clear local and inform user.

**Rationale**: Spec/PRD require it; same queue as create.

**Alternatives considered**: Online-only mutations — fails FR-004 and edge cases already in spec.

---

## 6. User search

**Decision**: `GET /api/v1/users/search?q=&cursor=&limit=` — case-insensitive contains on `username` and `displayName` (or project’s display name field); cursor pagination; max page size enforced; empty/short `q` returns empty page (no dump). FE debounce ~300 ms. Response: id, username, displayName, avatarUrl, bio only (no posts).

**Rationale**: PRD FR-SOC-06; profile discoverability independent of post visibility.

**Alternatives considered**:
- Full-text search engine — overkill for demo scale.
- Username-only — weaker UX vs PRD “username or display name”.

---

## 7. Comment edit/delete

**Decision**: `PATCH /api/v1/comments/:id` and `DELETE /api/v1/comments/:id`; author-only; must still be allowed to view parent post; add `updatedAt` on `PostComment`. List remains cursor-ordered by `createdAt`. Hard delete (row removed); cascade notification `commentId` SetNull already in schema.

**Rationale**: PRD paths; clarified ownership; hard delete matches “disappears from thread”.

**Alternatives considered**: Soft-delete placeholder comments — not requested; more UI complexity.

---

## 8. Phase 11 confirmation approach

**Decision**: Treat messenger offline implementation as baseline; run a written confirmation script ([contracts/phase11-confirmation.md](./contracts/phase11-confirmation.md)) covering PRD Phase 11 exit criteria; remediate failures in this feature; write `phase-completion-report` (or equivalent) when green. Do not redesign Messenger UX.

**Rationale**: Spec US6 / FR-020–022; calls already shipped with provisional gate.

**Alternatives considered**:
- Re-implement offline chat from scratch — wasteful.
- Verbal-only confirmation — fails documentation / FR-022.

---

## 9. Real push (FCM) stack

**Decision**:
- **Mobile**: `expo-notifications` on Expo Dev Client; obtain device push token; register with backend; handle notification response → route to conversation or post detail.
- **Android**: FCM via Expo/EAS credentials.
- **iOS**: APNs via Expo/EAS (FCM not required on-device for iOS when using Expo’s push pipeline **or** Firebase iOS — choose **Expo Push + FCM/APNs credentials** for simplest Expo path **OR** direct FCM HTTP v1 to device tokens).
- **Server**: Prefer **Firebase Admin** sending to **native device tokens** stored as `DevicePushToken` (platform `ANDROID` | `IOS`, token string, userId). If Expo Push tokens (`ExponentPushToken[...]`) are used instead, server may call Expo Push API — **canonical choice for this plan: store Expo push tokens and send via Expo Push API** when using `expo-notifications.getExpoPushTokenAsync`, **unless** owner later prefers raw FCM. Constitution says “FCM”; Expo’s Android transport is FCM. Document env: `FCM`/`FIREBASE_*` or `EXPO_ACCESS_TOKEN` as chosen at implement — **selected default: Expo push tokens + Expo Push API for send**, with EAS FCM+APNs configured so both OS demos work. Record Firebase project for Android FCM under the hood.

**Rationale**: Spec requires both OS demos; Expo Push is the path of least resistance for Dev Client dual-OS; still “real device push” not in-app. Aligns with no preference toggles.

**Alternatives considered**:
- `@react-native-firebase/messaging` only — heavier native config; valid but slower for Expo.
- Android-only push — rejected by clarification B (both OS required).
- In-app only — rejected by owner / Phase 13.

**Push rules**:
- Message: skip if recipient has that conversation actively open (socket presence or “active conversation id” heartbeat); never notify sender.
- Social like/comment: notify post author except self; tap → post detail.
- Payload: type, conversationId or postId, notification id optional; **no full message/post body**.
- Register `POST /devices/push-tokens`; revoke `DELETE /devices/push-tokens/:id` or by token on logout.

---

## 10. Notification preference toggles

**Decision**: Out of scope; all supported pushes default on (clarified).

**Rationale**: Session 2026-12-06 Option B.

**Alternatives considered**: Per-type settings UI — deferred.

---

## 11. Dependency justification (implement-time pin)

| Dependency | Purpose | Why not existing |
| --- | --- | --- |
| `expo-notifications` | Device push permissions, token, listeners | Not in FE package.json |
| Expo Push API and/or `firebase-admin` | Server send | No push sender today |
| Video duration APIs (existing Expo modules) | ≤30 s gate for posts | Image-only compose today |

Versions pinned in lockfiles at implement; recorded in phase report / ARCHITECTURE update.

---

## 12. Existing code reuse map

| Area | Reuse |
| --- | --- |
| Posts create/feed/like/comment/share | Extend; add PATCH/DELETE + clientPostId |
| Uploads signatures | Extend for post video |
| Messenger SQLite + sync_queue + NetInfo | Extend op types + local_post |
| Chat `VIDEO_DURATION_EXCEEDED` | Same code/message pattern for posts |
| In-app Notifications | Keep; add FCM side-effect on create |
| Messages send path | Hook push after persist |
