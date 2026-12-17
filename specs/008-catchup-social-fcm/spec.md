# Feature Specification: Close Social Gaps, Confirm Offline Chat, Real Push

**Feature Branch**: `008-catchup-social-fcm`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Làm các tính năng sau 1. Đóng Phase 5–9 còn thiếu: sửa/xóa bài → video post → offline post sync → search user → sửa/xóa comment 2. Xác nhận Phase 11 offline chat (cổng trước calls — calls đã làm sớm) 3. Phase 13 FCM (push thật, không chỉ in-app)."

**Roadmap Phases**: Owner-directed catch-up covering incomplete **Roadmap Phase 5–9** gaps (ordered below), formal **Roadmap Phase 11** offline 1-1 chat confirmation (gate that was waived early for calls), and **Roadmap Phase 13** real device push (not in-app only).

**PRD coverage**: FR-SOC-03 (edit/delete posts); FR-SOC-02 Phase 7 (video posts ≤ 30 s); FR-SOC-09 (offline post sync); FR-SOC-06 (user search); FR-SOC-05 (edit/delete own comments); FR-CHAT-05 / Phase 11 exit criteria (offline 1-1 chat confirmation); FR-NOTI-01, FR-NOTI-02 (real push for messages and social interactions).

**Owner delivery order** (must be demonstrated in this sequence within the feature):

1. Edit / delete own posts  
2. Video posts (≤ 30 s)  
3. Offline post create + automatic sync  
4. Search users  
5. Edit / delete own comments  
6. Confirm Phase 11 offline chat against exit criteria (remediate gaps if any)  
7. Real device push notifications (Phase 13)

## Clarifications

### Session 2026-12-06

- Q: When an author edits an existing post, what are they allowed to change? → A: Text and visibility only (no replace/remove of image or video on edit)
- Q: For real push in this feature, must users be able to turn message and social notification types on/off in settings? → A: No — all supported push types default on; no preference toggles this feature
- Q: When a member taps a social push (like or comment on their post), where should the app open? → A: Always open the related post detail
- Q: For Phase 13 acceptance, on which platforms must real device push be demonstrated? → A: Both Android and iOS required for Phase 13 done
- Q: May a member publish a post that has video (or image) but no text? → A: Yes — text optional when image or video is present

## User Scenarios & Testing *(mandatory)*

Actors: a **signed-in member** (author, commenter, searcher); a **viewer** subject to post visibility; a **chat peer**; a **push recipient**; the **capstone evaluator** verifying demo flows.

### User Story 1 - Edit and delete my posts (Priority: P1)

A signed-in member who owns a post can edit its text and/or visibility, or delete it. Edit does **not** allow replacing or removing existing image/video media (media stays as published; changing media requires a new post). Only the author may change or remove the post. Unauthorized viewers never receive post content they are not allowed to see. Local-only drafts that never reached the server are edited (text/visibility) or deleted locally without a server round-trip. Server-backed posts updated or deleted while offline update the author’s UI immediately and sync when connectivity returns (covered with offline sync in User Story 3).

**Why this priority**: Closes the Phase 5 ownership gap; without edit/delete, authors cannot correct or remove published content.

**Independent Test**: As author, edit text and visibility on an own post and confirm viewers see the update; delete the post and confirm it disappears for author and viewers; as non-author, confirm edit/delete is refused.

**Acceptance Scenarios**:

1. **Given** a signed-in author viewing their own post, **When** they edit text and/or visibility and save, **Then** the updated content and visibility are shown to them and to viewers who still have permission under the new visibility, and any existing media is unchanged.
2. **Given** a signed-in author viewing their own post, **When** they delete it and confirm, **Then** the post is no longer available in feed, profile, or detail for any viewer, and associated media metadata is cleaned up safely (retryable if remote media cleanup fails).
3. **Given** a signed-in member who is not the author, **When** they attempt to edit or delete the post, **Then** the action is rejected and the post is unchanged.
4. **Given** a post that exists only on the author’s device (never confirmed by the server), **When** the author edits text/visibility or deletes it, **Then** the change applies locally immediately without requiring a successful server call.
5. **Given** a FOLLOWERS-only post after visibility change or delete, **When** a non-follower (or former allowed viewer) requests it, **Then** they receive a denied/unavailable outcome and no post body.
6. **Given** a post that already has image or video media, **When** the author opens edit, **Then** they cannot replace or remove that media through the edit flow.

---

### User Story 2 - Publish video posts up to 30 seconds (Priority: P1)

A signed-in member can create a post that includes a video of at most 30 seconds. Text is optional when video (or image) is attached; a post with neither text nor media is rejected. Videos longer than 30 seconds or with unreadable duration are rejected before they enter any queue. Uploaded media is not stored as raw files in the server database; the app never embeds server media secrets. Feed and detail show the video for viewers who pass the post’s visibility rules.

**Why this priority**: Completes Phase 7 media capability after text/image paths; required before offline video post sync is meaningful.

**Independent Test**: Publish a ≤ 30 s video post and see it on the author’s feed and as an allowed viewer; attempt > 30 s and confirm rejection with a clear reason; confirm unauthorized viewers cannot access the video post content.

**Acceptance Scenarios**:

1. **Given** a signed-in member with a video ≤ 30 seconds, **When** they create a post with that video (and optional text/visibility), **Then** the post appears for them and for allowed viewers with playable video even if text is empty.
2. **Given** a video longer than 30 seconds or with unreadable duration, **When** the member attempts to create the post, **Then** creation is rejected with a clear reason and nothing is queued or published.
3. **Given** a FOLLOWERS-only video post, **When** a non-follower requests feed, detail, or media access, **Then** content is denied.
4. **Given** a successful video post, **When** an evaluator inspects client configuration, **Then** no server media secret is present in the mobile client.

---

### User Story 3 - Create posts offline and sync automatically (Priority: P1)

A signed-in member can compose a text, image, or video post while offline (or lose connectivity before send). The post is saved locally with a client-generated id, chosen visibility (default PUBLIC), and a visible pending state on the author’s feed immediately. After force-close and relaunch, pending posts remain. When connectivity returns, the system syncs automatically without requiring a second send tap. Retries never create duplicate server posts. Another account on the same device never sees this author’s pending items. Local media files are kept until upload and server metadata confirmation succeed (or the user resolves a permanent failure).

**Why this priority**: Phase 8 exit criteria; offline integrity is a core product promise for posts.

**Independent Test**: Airplane mode → create text (and separately media) post → force-close → relaunch → restore network → confirm auto-sync, single server copy, correct visibility, and account isolation with a second login on the same device.

**Acceptance Scenarios**:

1. **Given** the device is offline, **When** the author creates a post, **Then** it appears immediately on their feed as pending/queued and survives force-close + relaunch.
2. **Given** pending posts exist, **When** connectivity and a reachable service return, **Then** posts sync automatically in creation order per author without the user tapping send again.
3. **Given** the server already accepted a post but the client lost the response, **When** sync retries, **Then** no second server post is created for the same client id.
4. **Given** sync fails permanently or needs user action, **When** the author views the pending item, **Then** they see a failed state and can retry manually.
5. **Given** account A has pending posts, **When** the device switches to account B, **Then** B does not see A’s pending posts; A’s pending items are not deleted merely by logout.
6. **Given** a video > 30 seconds, **When** the author is offline, **Then** it is rejected before entering the offline queue.
7. **Given** an offline-created post with FOLLOWERS visibility, **When** it later syncs, **Then** the server stores FOLLOWERS and allowed viewers see it under that rule.

---

### User Story 4 - Search for users (Priority: P2)

A signed-in member searches by username or display name and sees matching profiles (username, display name, avatar, bio). Results are limited and the search input is debounced. Post visibility never hides a profile from search. Post content is not returned in search results when the searcher may not view those posts.

**Why this priority**: Completes Phase 9 discovery; enables finding people to follow or message.

**Independent Test**: Seed users with distinct usernames/display names; search partial matches; confirm profile fields; confirm private posts are not leaked via search payloads.

**Acceptance Scenarios**:

1. **Given** signed-in member M and users matching a query, **When** M searches by username or display name, **Then** matching users appear with username, display name, avatar, and bio.
2. **Given** a short or empty query after debounce rules, **When** M searches, **Then** the system does not return an unbounded dump of all users (empty or guidance state as appropriate).
3. **Given** a user whose posts are FOLLOWERS-only and M does not follow them, **When** M searches, **Then** the profile still appears in results, but post bodies that M cannot view are not included in the search response.
4. **Given** rapid typing, **When** M enters a query, **Then** requests are debounced so the UI remains usable and results correspond to the settled query.

---

### User Story 5 - Edit and delete my comments (Priority: P2)

A signed-in member can edit or delete comments they authored on posts they are allowed to view. They cannot edit or delete others’ comments. Comment lists remain ordered and paginated. Attempting to comment-mutate on a post the member cannot view is rejected.

**Why this priority**: Closes the remaining Phase 9 comment ownership gap (create/list assumed already available).

**Independent Test**: Author edits own comment text; deletes own comment; non-author attempt fails; mutate on an invisible post fails.

**Acceptance Scenarios**:

1. **Given** member C authored a comment on a visible post, **When** C edits the comment text, **Then** viewers of that comment thread see the updated text.
2. **Given** member C authored a comment, **When** C deletes it, **Then** the comment disappears from the thread for all viewers.
3. **Given** member D did not author the comment, **When** D attempts edit or delete, **Then** the action is rejected and the comment is unchanged.
4. **Given** member C cannot view the post, **When** C attempts to edit or delete a comment on it, **Then** the action is rejected.

---

### User Story 6 - Confirm Phase 11 offline 1-1 chat (Priority: P1)

Before treating the early calls work as fully gated, the owner and evaluator confirm Roadmap Phase 11 exit criteria for **direct (1-1) offline chat**. The product already includes messenger offline queue work; this story requires a verification pass against the Phase 11 checklist and remediation of any failing criterion. Confirmation is recorded only when all Phase 11 exit criteria pass.

**Why this priority**: Constitution and PRD gate calls behind confirmed Phase 11; calls shipped early with a provisional acceptance — this story closes that gate formally.

**Independent Test**: Run the Phase 11 exit script with two accounts: offline text send, force-close survival, auto-sync, no duplicate on retry, catch-up of peer messages after reconnect, account isolation, media pending retention until success or user-handled failure.

**Acceptance Scenarios**:

1. **Given** a direct conversation with local history, **When** the device goes offline and the member sends text, **Then** the message appears immediately as pending and survives force-close + relaunch.
2. **Given** pending outbound messages, **When** connectivity returns, **Then** they sync automatically without a second send tap and retries do not create duplicates.
3. **Given** a peer sent messages while this device was offline, **When** this device reconnects, **Then** those messages are loaded into the conversation (catch-up).
4. **Given** account A has pending chat items, **When** account B is used on the same device, **Then** B does not see A’s queue; data does not mix across accounts.
5. **Given** offline media send for chat, **When** upload has not completed, **Then** local media is retained until success or the user resolves a permanent failure; videos > 30 s never enter the queue.
6. **Given** all Phase 11 exit criteria pass (including any remediations from this feature), **When** the owner reviews the phase report, **Then** Phase 11 is marked confirmed and the early calls gate debt is cleared.

---

### User Story 7 - Real device push notifications (Priority: P1)

When the app is in background or the recipient is not actively viewing the relevant conversation, the system delivers **real device push** (not only in-app notification center items) for new chat messages (direct and group) and for social interactions (like/comment on the recipient’s content), consistent with product notification rules. The sender never receives a push for their own action. Push payloads must not contain full private message or post bodies. Tapping a message push opens the correct conversation; tapping a social (like/comment) push always opens the related post detail. Device push tokens are registered, updated, and revoked on logout or token rotation. Per-type notification preference toggles are **out of scope** for this feature; message and social pushes default to on whenever OS permission and a valid token exist.

**Why this priority**: Phase 13; owner requires real push beyond the existing in-app notification center.

**Independent Test**: Two devices/accounts — send a message while recipient has the conversation closed/backgrounded and confirm a system push arrives and opens the chat; like/comment and confirm social push; confirm sender gets none; revoke token on logout and confirm pushes stop for that device session.

**Acceptance Scenarios**:

1. **Given** recipient R is signed in with a registered push token and is not viewing conversation X, **When** another member sends a message in X (direct or group), **Then** R receives a real device push that does not include the full private message body.
2. **Given** R taps that message push, **When** the app opens, **Then** conversation X is shown (after auth if needed).
3. **Given** someone likes or comments on R’s post, **When** R is not the actor, **Then** R receives a real device push (or in-app + push per product rules) without notifying the actor; **When** R taps that social push, **Then** the related post detail opens (after auth if needed).
4. **Given** the actor is the same user as the recipient would be, **When** they like/comment/send, **Then** no push is sent to themselves.
5. **Given** R logs out or the token is rotated, **When** registration/revocation runs, **Then** stale tokens are not left active for that user-device binding.
6. **Given** R is already actively viewing the conversation that received a new message, **When** the message arrives, **Then** the system does not send a redundant message push for that conversation (in-thread UI update is enough).

---

### Edge Cases

- Edit/delete on a post that another process already deleted: show unavailable; no crash.
- Offline edit/delete of a server-backed post: UI updates immediately; sync applies later; conflict if server already deleted → clear local and inform user.
- Video duration exactly 30.0 s: allowed; any reading above 30 s: rejected.
- Media-only post (image or video, empty text): allowed; post with neither text nor media: rejected.
- Offline compose while logged out: blocked (must be signed in).
- Sync while API appears “online” to the OS but service is unreachable: treat as transient; retry with backoff; do not mark sent.
- Search with special characters or very long strings: safe empty/no-match behavior; no error dump.
- Comment edit empty text: rejected with validation message.
- Phase 11 confirmation finds a failing exit criterion: remediate before marking confirmed; do not claim Phase 11 done.
- Push permission denied by OS: app remains usable; explain that pushes will not arrive until permission is granted; in-app notifications still work where already implemented.
- Multiple devices for one account: each registered device may receive pushes; logout on one device revokes that device’s token only.

## Requirements *(mandatory)*

### Functional Requirements

#### Post ownership (Phase 5 gap)

- **FR-001**: Only the post author MUST be able to edit their post’s text and visibility or delete the post; the server MUST enforce ownership (client hiding alone is insufficient).
- **FR-001a**: Post edit MUST allow changing text and visibility only; it MUST NOT allow replacing or removing existing image or video media (authors who need different media MUST create a new post).
- **FR-002**: Deleting a synced post MUST remove it from feeds/profiles/detail for all viewers and MUST clean up associated media metadata with safe, retryable remote media deletion.
- **FR-003**: Posts that exist only locally MUST support immediate local edit (text/visibility) and local delete without requiring a server call.
- **FR-004**: Offline edit/delete of server-backed posts MUST update the author’s UI immediately and MUST be queued for sync; visibility rules MUST be re-evaluated after successful sync.

#### Video posts (Phase 7)

- **FR-005**: Members MUST be able to create posts that include video with duration ≤ 30 seconds.
- **FR-005a**: Text MUST be optional when a post includes image or video media; a create attempt with neither non-empty text nor media MUST be rejected.
- **FR-006**: Videos longer than 30 seconds or with unreadable duration MUST be rejected on the client before queueing and MUST be rejected by the server if submitted.
- **FR-007**: Post video media MUST NOT be stored as raw files in the server database; the mobile client MUST NOT contain server media secrets.

#### Offline post sync (Phase 8)

- **FR-008**: Offline (or pre-send connectivity loss) post creation MUST persist locally with a client-generated post id, selected visibility (default PUBLIC), and a pending state visible on the author’s feed before acknowledging success to the user.
- **FR-009**: Pending posts MUST survive force-close and app relaunch and MUST auto-sync when the app detects connectivity and a reachable service, without requiring the user to tap send again.
- **FR-010**: Sync retries MUST be idempotent: the same client post id MUST never create two server posts.
- **FR-011**: Creation order MUST be preserved per author for pending posts; errors MUST be classified (transient retry vs permanent failed with reason vs auth recovery); users MUST be able to manually retry failed items.
- **FR-012**: Pending posts and local media MUST be partitioned by user account; logout MUST NOT delete pending items; another account on the same device MUST NOT see them.
- **FR-013**: Local media files MUST be retained until upload succeeds and the server confirms metadata (or the user resolves permanent failure); OS-deleted files MUST mark the item failed and prompt re-selection.
- **FR-014**: Offline post sync MUST use the same sync engine family as chat message sync (one queue/retry mechanism, not a second parallel retry system).

#### User search (Phase 9)

- **FR-015**: Signed-in members MUST be able to search users by username or display name with limited result pages and client debounce.
- **FR-016**: Search results MUST include username, display name, avatar, and bio; profile discoverability MUST NOT be hidden by post visibility.
- **FR-017**: Search MUST NOT return post bodies the searcher is not allowed to view.

#### Comment ownership (Phase 9 gap)

- **FR-018**: Comment authors MUST be able to edit and delete their own comments on posts they are allowed to view; non-authors MUST be refused.
- **FR-019**: Comment lists MUST remain deterministically ordered and cursor-paginated; mutate attempts on posts the actor cannot view MUST be rejected.

#### Phase 11 confirmation

- **FR-020**: The project MUST verify all Roadmap Phase 11 exit criteria for offline 1-1 chat (pending send, force-close survival, auto-sync, no duplicates, reconnect catch-up, account isolation, media pending retention).
- **FR-021**: Any failing Phase 11 criterion discovered during verification MUST be remediated in this feature before Phase 11 is marked confirmed.
- **FR-022**: Phase 11 confirmation MUST be explicitly recorded (phase report / owner confirmation) so the early calls gate debt is cleared; calls behavior itself is out of scope for rework here unless broken by chat sync remediations.

#### Real push (Phase 13)

- **FR-023**: The system MUST deliver real OS-level device push notifications for new chat messages (direct and group) when the recipient is not actively viewing that conversation.
- **FR-023a**: Phase 13 acceptance MUST demonstrate real device push on **both Android and iOS** (permission granted, token registered); completing only one OS does not satisfy this feature’s push done criteria.
- **FR-024**: The system MUST deliver real device push notifications for like and comment interactions on the recipient’s content (actor excluded).
- **FR-025**: Push payloads MUST NOT contain full private message text or full private post/comment bodies.
- **FR-026**: Tapping a message push MUST open the correct conversation; tapping a social (like or comment) push MUST open the related post detail (not the Notifications center as the primary destination).
- **FR-027**: Device push tokens MUST be registered, updated on rotation, and revoked on logout (or equivalent end of session on that device).
- **FR-028**: Existing in-app notification center behavior MAY remain; this feature MUST NOT treat in-app-only alerts as satisfying Phase 13.
- **FR-029**: This feature MUST NOT require in-app per-type push preference toggles; supported message and social pushes MUST default to on (subject only to OS permission and token registration).

### Key Entities

- **Post**: Author-owned content (text and optional image/video), visibility (PUBLIC | FOLLOWERS), sync state for local/pending/sent/failed, client post id, optional server id.
- **Post media**: Local file reference and/or remote media metadata; duration for video; retained until safe cleanup.
- **Comment**: Author-owned text on a post; editable/deletable only by author; subject to post visibility for access.
- **User search hit**: Public profile summary fields used in discovery (username, display name, avatar, bio).
- **Sync queue item**: Pending create/update/delete for posts or messages; attempt count, last error, status.
- **Chat message (1-1)**: Local/pending/sent message with client message id; subject to Phase 11 offline rules.
- **Push registration**: Binding between user, device, and push token; active until revoked.
- **Push notification**: Minimal payload referencing conversation or social target without full private content.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a demo with two accounts, an author edits and deletes their own post successfully; a non-author cannot; unauthorized viewers never see deleted or forbidden content (100% of ownership checks in the demo script pass).
- **SC-002**: A ≤ 30 s video post publishes and plays for an allowed viewer (including a demo case with empty text); a > 30 s video is rejected before publish in 100% of demo attempts.
- **SC-003**: An offline-created post remains after force-close, auto-syncs within 30 seconds of restored reachable connectivity in demo conditions, and appears exactly once on the server.
- **SC-004**: Switching accounts on one device shows 0 pending posts belonging to the other account.
- **SC-005**: User search returns matching profiles by username or display name within 2 seconds under normal demo load for a settled query; results always show the four required profile fields.
- **SC-006**: Comment authors can edit and delete their comments; non-authors fail; success rate for the scripted ownership cases is 100%.
- **SC-007**: All Phase 11 exit-criteria checks in the confirmation script pass (or pass after remediation), and the owner records Phase 11 as confirmed.
- **SC-008**: With the app backgrounded, a recipient receives a real device push for a new chat message in ≥ 95% of demo attempts when OS permission is granted and a token is registered; tap opens the correct conversation. This message-push demo MUST succeed on **both an Android device and an iOS device**.
- **SC-009**: Like/comment on another user’s post produces a real device push to the content owner (not the actor) in the demo script when permission/token are valid; tapping that push opens the related post detail. Social-push demo MUST be shown on **both Android and iOS** (may reuse the same scripted flow on each OS).
- **SC-010**: After logout, that device no longer receives pushes for the logged-out account in the demo verification (verified on each OS used for SC-008/SC-009).

## Assumptions

- Owner explicitly directs a **single catch-up feature** spanning listed Phase 5–9 gaps, Phase 11 confirmation, and Phase 13 push, delivered in the stated order — overriding the usual “one Roadmap Phase per working slice” preference for this catch-up only.
- Text feed/create, image posts, like/unlike, create/list comments, share-to-profile, and in-app notification center are **already delivered or out of scope** unless a blocker appears while closing the listed gaps.
- Messenger (direct + group) including offline message queue from feature `006-messenger-group-chat` is the baseline for Phase 11 confirmation; this feature verifies and remediates rather than redesigning chat UX.
- Voice/video calls (feature `007`) remain as shipped; this feature does not re-specify calling except insofar as Phase 11 confirmation clears the documented early-gate debt.
- Phase 12 group chat is treated as already covered by the messenger feature for the purpose of starting Phase 13 push (PRD orders 13 after 12; group messaging already exists in-product).
- Real device push uses the project’s approved push channel (FCM per constitution/PRD); requirements above stay outcome-focused.
- Like and comment **create** flows already exist; this feature adds **edit/delete** for comments and ensures social pushes fire for like/comment events.
- OS push permission may be denied; product still functions with in-app notifications only in that case, but Phase 13 demo success criteria require permission-granted **Android and iOS** devices.
- UI language remains English; no web client; no E2E encryption; no group calls; no deepfake work in this feature.
- Out of scope: post share redesign, recommendation algorithms, stories/reels, group calls, call push for missed calls, deepfake, changing auth model, web admin.

## Out of Scope

- Reworking call media/signaling except fixes forced by chat sync remediations.
- In-app notification center redesign (already specified in `005-share-notifications`).
- Push for missed/incoming calls.
- In-app notification preference toggles (message/social types default on).
- Account-level privacy controls beyond per-post visibility.
- Editing another user’s content; moderating/reporting workflows.
- Replacing or removing media on an existing post via edit (text/visibility edit only).
- Roadmap Phase 15–16 work.
