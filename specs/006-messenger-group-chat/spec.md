# Feature Specification: Messenger (Direct + Group Chat)

**Feature Branch**: `006-messenger-group-chat`

**Created**: 2026-12-03

**Status**: Draft

**Input**: User description: "Implement messenger feature (include group chat)" with two owner-provided UI mockups (conversation list; 1-1 chat thread).

**Owner direction**: Build the in-app Messenger experience matching the provided list and thread mockups, including **group chat**. Aligns with product chat requirements for conversation list, realtime text/media messaging, and group management (`prd.md` FR-CHAT-01–04, FR-CHAT-08), with offline send/sync for messages included so chat remains usable after reconnect (FR-CHAT-05 principles applied to both direct and group).

**Out of scope for this feature**: Voice/video calling (call icons may appear as non-functional placeholders), group calls, push notifications for new messages (separate from in-app social notifications), message delete/recall policies beyond basic send failures, and web clients.

## Clarifications

### Session 2026-12-03

- Q: For the first messenger release, must offline message queue and auto-sync after reconnect be accepted as done, or is online-only chat enough for now with offline deferred? → A: Offline queue + sync required in this feature (US5 / FR-012 / SC-005 must pass)
- Q: Who is a signed-in member allowed to start a new direct chat with? → A: Only people I follow (or who follow me)
- Q: When should a conversation’s unread indicator clear for the current user? → A: Clear when the conversation is opened
- Q: Which message status levels must this messenger feature show to the sender? → A: sending / sent / delivered / read / failed
- Q: In a group chat, when should the sender’s message show as “read”? → A: Show per-member read detail (e.g. “Read by 2 of 3”) instead of a single read state

## User Scenarios & Testing *(mandatory)*

Actors: signed-in **members** who chat 1-1 or in groups; a **group owner**; other **group members**; the **evaluator** verifying a two-or-more-account demo.

### User Story 1 - Browse and open conversations (Priority: P1)

A signed-in member opens Messenger from bottom navigation and sees a conversation list matching the mockup structure: brand/header, search field (“Search conversation”), optional horizontal “active/recent people” row, and conversation cards showing avatar (or group image), title, latest message preview, relative time, and unread indication. Tapping a card opens that conversation. List is ordered by most recent activity.

**Why this priority**: Without a list, messenger is unreachable as a product surface.

**Independent Test**: With seeded or created chats, open Messenger; search filters by name; open a conversation and return; unread badge clears or updates after viewing as specified.

**Acceptance Scenarios**:

1. **Given** a signed-in member with at least one conversation, **When** they open Messenger, **Then** they see conversations sorted by latest activity with title, preview, time, and avatar/group image.
2. **Given** unread messages exist in a conversation, **When** the list loads, **Then** that row shows a clear unread indicator (and darker/bolder preview treatment consistent with the mockup).
3. **Given** the member types in Search conversation, **When** the query matches names, **Then** the list filters to matching direct partners or group titles; empty query restores the full list.
4. **Given** the member taps a conversation card with unread items, **When** the chat thread opens, **Then** that conversation’s unread indicator clears for them (opening the thread is enough; scrolling to each message is not required).
5. **Given** the member has no conversations, **When** they open Messenger, **Then** they see a calm empty state with a way to start a chat with an eligible peer (not an error).
6. **Given** the member tries to start a direct chat with someone they neither follow nor are followed by, **When** they attempt create/open, **Then** the action is rejected or that person is not offered as a start-chat target.

---

### User Story 2 - Send and receive 1-1 text in realtime (Priority: P1)

Two signed-in members who already have a follow relationship (A follows B and/or B follows A) open or create a direct conversation and exchange text messages. New messages appear in near-real time while both are online. The thread UI matches the mockup: back control, peer identity + active/presence cue when available, date separator, left (received) / right (sent) bubbles, timestamps, and a composer with placeholder “Message…”.

**Why this priority**: Core messenger value; required before media and groups are useful.

**Independent Test**: As A and B, open direct chat; A sends text; B sees it without manual refresh while online; history remains after leaving and re-entering the thread.

**Acceptance Scenarios**:

1. **Given** A and B are signed in and at least one follows the other, **When** A starts or opens a direct chat with B and sends text, **Then** A sees the message as sent in the thread and B receives it while online without needing to leave the screen.
2. **Given** a direct chat with prior messages, **When** either party opens it, **Then** recent history loads (paginated if long) in chronological order.
3. **Given** A is not a member of a conversation, **When** A attempts to send or read it, **Then** access is denied.
4. **Given** A sends a message in a **direct** chat, **When** the server has accepted it, **Then** the UI shows **sent**; when the peer’s client has received it, **delivered**; when the peer has opened the conversation, **read**.
5. **Given** A sends a message in a **group** chat, **When** some members have opened the conversation and others have not, **Then** A sees **per-member read detail** (e.g. “Read by 2 of 3”) rather than a single all-or-nothing read label.
6. **Given** send fails (offline queue failure or permanent error), **When** the failure is known, **Then** the message shows a **failed** state with retry.
7. **Given** a message is still uploading or in flight, **When** A views the thread, **Then** it shows **sending** until the server accepts it.

---

### User Story 3 - Send images and short videos in chat (Priority: P1)

In a direct or group conversation, a member attaches an image or video from the device (gallery control on the composer, per mockup). Videos longer than 30 seconds are rejected before send. Media appears as a preview in the bubble after successful send.

**Why this priority**: Mockup and product requirements both include media in chat; needed for a credible demo.

**Independent Test**: Send an image 1-1; peer sees it; attempt a >30s video and confirm rejection; send a ≤30s video successfully.

**Acceptance Scenarios**:

1. **Given** a conversation the member can send in, **When** they pick an image and send, **Then** the image appears in the thread for sender and (when online) recipients.
2. **Given** a video ≤ 30 seconds, **When** they send it, **Then** it appears as chat media after upload/send succeeds.
3. **Given** a video > 30 seconds or with unreadable duration, **When** they attempt send, **Then** the app rejects it with a clear reason and does not enqueue it.
4. **Given** media upload fails, **When** the error is shown, **Then** the member can retry without silently losing the draft intent (failed state visible).

---

### User Story 4 - Create and use group chats (Priority: P1)

A member creates a group with a name and at least three members including themselves, becomes owner, and members can exchange the same text/media messages as in direct chat. Non-members cannot read or send. Owner can rename, add, and remove other members; members can leave; owner must transfer ownership before leaving.

**Why this priority**: Explicitly requested (“include group chat”).

**Independent Test**: Create group of 3; send text as each member; fourth user cannot access; owner adds a member; member leaves; reject create with only 2 people.

**Acceptance Scenarios**:

1. **Given** a signed-in member, **When** they create a group with fewer than 3 total members (including self), **Then** creation is rejected with a clear reason.
2. **Given** a valid create (name + ≥3 members including creator), **When** creation succeeds, **Then** the group appears in all members’ conversation lists and the creator is owner.
3. **Given** a group member, **When** they send text/media, **Then** other current members can read it; a non-member cannot; the sender can see how many / which members have read (per-member read detail).
4. **Given** the owner, **When** they rename the group or add/remove another member, **Then** the change is visible to remaining members on next sync/realtime update.
5. **Given** a non-owner member, **When** they leave, **Then** they no longer receive or send in that group; the group may continue with fewer than 3 members and does **not** auto-convert to a 1-1 chat.
6. **Given** the owner wants to leave, **When** they have not transferred ownership, **Then** leave is blocked until ownership is transferred to another member.

---

### User Story 5 - Offline compose and sync for messages (Priority: P1)

A member can compose and send text (and queue media where already picked) while offline; the message appears immediately locally as pending; after force-close and reopen it remains; when connectivity returns it syncs without duplicate sends. Cached conversation history remains readable offline. New messages from others are not received while fully offline but are backfilled after reconnect.

**Why this priority**: Owner clarified that offline queue + auto-sync is **required for this feature’s acceptance** (not deferrable); without it the messenger exit criteria are incomplete.

**Independent Test**: Go offline; send text; kill app; reopen offline (pending still there); go online; message appears for peer once; no duplicates on retry.

**Acceptance Scenarios**:

1. **Given** the member is offline in a conversation, **When** they send text, **Then** it appears locally as pending/queued without claiming server success.
2. **Given** pending messages exist, **When** the app is force-closed and reopened, **Then** pending messages are still present for that account.
3. **Given** connectivity returns, **When** sync runs, **Then** pending messages reach the server and peers without creating duplicates on retry.
4. **Given** another account on the same device, **When** they open Messenger, **Then** they do not see the first account’s pending queue or private history.

---

### User Story 6 - Thread chrome and navigation polish (Priority: P2)

Chat thread shows back navigation, peer/group title, optional “active now” / presence cue when known, composer with attachment and quick thumbs-up/emoji affordances from the mockup. Call and video icons may render as disabled placeholders (no calling). Bottom nav Messages tab opens the conversation list and shows active state.

**Why this priority**: Completes mockup fidelity after core messaging works.

**Independent Test**: Open thread from list; back returns to list; thumbs-up sends a quick reaction message or equivalent; call buttons do nothing harmful (disabled/stub).

**Acceptance Scenarios**:

1. **Given** a thread is open, **When** the member taps back, **Then** they return to the conversation list without losing session.
2. **Given** the mockup composer controls, **When** the member uses the quick thumbs-up control, **Then** a simple positive reaction message (e.g. thumbs-up character) is sent using the normal send path.
3. **Given** call/video icons are visible, **When** tapped, **Then** they do not start a call (disabled or “coming soon”); no crash.
4. **Given** BottomNav Messages, **When** selected, **Then** Messenger list opens and the tab appears active.

---

### Edge Cases

- Opening a chat with self is rejected.
- Creating a second direct conversation with the same peer reuses the existing direct conversation (no duplicate 1-1 threads).
- Very long text is accepted up to a documented reasonable limit or truncated with validation error.
- Member removed from group mid-compose: send fails with membership error; UI returns to list or shows access lost.
- Pagination: loading older messages does not scramble newer ones; no duplicate message ids in the thread.
- Media missing after failed local file cleanup: message marked failed with re-pick guidance.
- Search with no matches: empty filtered state, not a hard error.
- Group with deleted/unavailable member avatar: fallback initials; list still usable.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Signed-in users MUST open Messenger from primary navigation and see their conversations.
- **FR-002**: Conversation list MUST show identity (peer or group), latest preview, activity time, unread indication, and support search by conversation title/peer name. Unread for the current user MUST clear when they open that conversation’s thread.
- **FR-016**: Opening a conversation thread MUST mark that conversation as read for the current user without requiring an extra “mark read” action or scroll-to-bottom.
- **FR-003**: Users MUST open an existing direct conversation or start one with another signed-in user **only if** the viewer follows that user or that user follows the viewer (one-way follow is enough); reuse the existing direct thread if already present. Starting a direct chat with a user with no follow edge in either direction MUST be denied.
- **FR-004**: Users MUST send and receive text messages in conversations they belong to, with near-real-time delivery while online.
- **FR-005**: Users MUST send images and videos in chat; videos MUST be rejected if longer than 30 seconds or duration cannot be read.
- **FR-006**: Every outbound message MUST carry a client-generated unique message id so retries do not create duplicates.
- **FR-007**: Message UI MUST expose sender-facing states **sending**, **sent**, **delivered**, **read**, and **failed**. **Sent** means the server stored the message; **delivered** means recipient client(s) have received it. For **direct** chats, **read** means the single peer opened the conversation (FR-016). For **group** chats, the sender MUST see **per-member read detail** (count and/or names such as “Read by 2 of 3”), not only a single boolean read flag for the whole group.
- **FR-008**: Users MUST create group conversations with a name and at least three members including the creator; creator is owner.
- **FR-009**: Group owners MUST rename groups, add members, and remove other members; members MUST leave; owners MUST transfer ownership before leaving.
- **FR-010**: Only current members MAY read or send in a conversation; non-members MUST be denied.
- **FR-011**: Conversation and message history MUST support pagination for long threads and long lists.
- **FR-012**: While offline, users MUST still view cached conversations/messages and queue outbound text messages locally until sync; sync MUST be automatic when connectivity returns without duplicate server rows. This requirement is **mandatory for feature completion** (not a later phase add-on).
- **FR-013**: Chat thread and list UIs MUST follow the owner mockups’ information architecture (search, cards, bubbles, composer, sections/timestamps).
- **FR-014**: Voice/video call controls MUST NOT place real calls in this feature (placeholders only).
- **FR-015**: Unauthenticated users MUST NOT list, read, or send chat data.

### Key Entities

- **Conversation**: Direct (exactly two members) or Group (named, owner, members); ordered by last activity; unread counts per member (reset when that member opens the thread).
- **Membership**: Links a user to a conversation with role (member/owner for groups) and join/leave state.
- **Message**: Belongs to a conversation; has sender, client message id, text and/or media, timestamps, and sender-visible lifecycle **sending → sent → delivered → read** (or **failed**). Group messages expose per-member read progress to the sender.
- **Chat media**: Image or video attached to a message, with duration rules for video.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Two accounts exchange a text message end-to-end while online within 3 seconds under normal local network conditions, visible in both threads without manual refresh.
- **SC-002**: A group of three members can be created and all three can send/receive at least one text message in that group in a single evaluator walkthrough.
- **SC-003**: Attempting to create a group with fewer than three members fails 100% of the time with a clear user-visible reason.
- **SC-004**: A video longer than 30 seconds is rejected before send in 100% of attempts in the demo checklist.
- **SC-005**: An offline-queued text message survives app restart and appears exactly once for the recipient after reconnect in the standard walkthrough.
- **SC-006**: Evaluators can map the running conversation list and thread screens to the provided mockups’ major regions (search, cards, bubbles, composer) without explanation.
- **SC-007**: At least 90% of scripted messenger walkthrough steps (list → open → send text → send image → create group → send in group) succeed on first attempt in the demo environment.

## Assumptions

- Messenger replaces the current Messages placeholder tab content; bottom navigation already exposes the entry.
- Direct chat is always between two distinct users; there is at most one direct conversation per pair.
- Eligibility to **start** a new direct chat requires a follow edge in either direction (I follow them or they follow me). Existing direct conversations remain open even if follows later change, unless a separate block/remove rule is added later (not in this feature).
- Group minimum size is three including the creator (product rule). Group member picks for create/add SHOULD prefer people the owner can relate to socially (followed / followers), consistent with direct-chat discovery.
- “Active now” / green presence dots use best-effort online presence when available; if presence is not yet reliable, UI may omit or show last-active neutrally without inventing false online state.
- Horizontal “stories/active users” row on the list shows eligible recent/follow-related people with openable direct chats; it is not a separate Stories product.
- Quick thumbs-up control sends a normal text message containing a thumbs-up character (or equivalent) rather than a separate reactions system.
- Emoji picker may be simplified or stubbed if full emoji UI is too large for the first cut; attachment + text + thumbs-up remain required.
- Offline sync for messages is in-scope and required for acceptance of this feature (text first; media follows the same queue rules when a local file is retained). Creating/renaming groups and membership changes still require connectivity.
- Call/video icons are visual placeholders only (Phase 14).
- Push/FCM for new chat messages is out of scope here (can remain future).
- English UI copy matching mockup labels where practical (“Search conversation”, “Message…”, “Delivered” / read indicators).
- Existing auth, profile avatars, and media upload capabilities are reused; no second chat stack.
- Sender status ladder sending → sent → delivered → read → (or failed) is required for acceptance; read receipts are in scope (not deferred).
- In groups, read is reported as per-member detail (e.g. “Read by 2 of 3”), not a single group-wide read toggle.
