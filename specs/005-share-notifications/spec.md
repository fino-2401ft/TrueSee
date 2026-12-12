# Feature Specification: Share Post to Profile & In-App Notifications

**Feature Branch**: `005-share-notifications`

**Created**: 2026-12-03

**Status**: Draft

**Input**: User description: "Implement the feature Share post (Will show that post in bio and the others can view it) and notification (when some one interact your post, UI design like pic provided)."

**Owner direction**: Owner requested this feature with a provided Notifications screen mockup. Scope is **share-to-profile** (so a shared post appears on the sharer’s bio/profile for permitted viewers) plus an **in-app notification center** for social interactions. Push delivery (FCM) and chat-message push are **out of scope** for this feature.

**Related product requirements**: Aligns with share intent in `prd.md` FR-SOC-07 and social interaction alerts in FR-NOTI-02, limited to in-app experience described below.

## User Scenarios & Testing *(mandatory)*

Actors: a **signed-in member** who owns posts or shares others’ posts; a **viewer** of another member’s profile; a **recipient** of interaction alerts; the **capstone evaluator** verifying demo flows.

### User Story 1 - Share a post onto my profile (Priority: P1)

A signed-in member viewing a post they are allowed to see taps Share. The post is recorded as shared by them and appears on their profile/bio area so other signed-in members who may view that profile can open and view the original post (subject to the original post’s visibility rules). The share count on the original post increases.

**Why this priority**: This is the owner’s primary ask for Share — not only counting shares, but making the shared post visible on the sharer’s profile for others.

**Independent Test**: As user A, share user B’s visible post; open A’s profile as user C; confirm the shared post appears and opens to the original content A was allowed to share; confirm B’s post share count increased by one.

**Acceptance Scenarios**:

1. **Given** signed-in user A can view post P authored by B, **When** A taps Share on P, **Then** the system records that A shared P, P’s share count increases by one, and A receives clear confirmation (or immediate UI update) that the share succeeded.
2. **Given** A has shared P, **When** another signed-in user who can view A’s profile opens A’s profile, **Then** they see P represented in A’s shared/profile content (not only in a private list for A).
3. **Given** a viewer opens a shared item on A’s profile, **When** they choose to view it, **Then** they see the original post content if they are still allowed to view P; if they are not allowed, they see a clear unavailable/restricted state instead of the content.
4. **Given** A already shared P, **When** A taps Share on P again, **Then** the system does not create a duplicate share entry for A→P (idempotent) and does not inflate the share count a second time for that same A→P pair.
5. **Given** A cannot view P (or is signed out), **When** A attempts to share P, **Then** the action is rejected and nothing appears on A’s profile.

---

### User Story 2 - Browse shared posts on a profile (Priority: P1)

On a member’s profile, viewers can distinguish the member’s own posts from posts they shared, or at least see shared items clearly attributed (“shared a post”) with enough preview to recognize the content (author, text/media thumb, authenticity cues already shown elsewhere when available).

**Why this priority**: Without a profile surface for shares, “show that post in bio” is incomplete.

**Independent Test**: Seed A with own posts and at least one share of B’s post; open A’s profile; confirm own posts and shared posts are both discoverable and labeled so a viewer understands which items A authored vs shared.

**Acceptance Scenarios**:

1. **Given** A authored posts and also shared others’ posts, **When** a signed-in viewer opens A’s profile, **Then** shared items are visible and clearly indicated as shares (not mislabeled as A’s original posts).
2. **Given** A has no shares, **When** a viewer opens A’s profile, **Then** the shared area/list is empty or omitted without error (own posts still behave as today).
3. **Given** a shared original post is later deleted or becomes invisible to the viewer, **When** the viewer looks at A’s profile, **Then** they see a safe placeholder or omission rather than a crash or broken layout.

---

### User Story 3 - Receive in-app notifications for post interactions (Priority: P1)

When someone likes, comments on, or shares the member’s post, or follows the member, the member sees an in-app notification. The Notifications screen matches the provided mockup’s information architecture: header (“Notifications” with short subtitle), All / Unread filters, grouped **NEW** and **EARLIER** sections, and cards with actor avatar, interaction badge, bold actor name + action text, relative time, optional post thumbnail, and unread indicator.

**Why this priority**: Owner supplied the Notifications UI as a required deliverable alongside Share.

**Independent Test**: As B, like and comment on A’s post and follow A; as A open Notifications; confirm corresponding items appear with correct type treatment and unread state; mark read and confirm Unread filter updates.

**Acceptance Scenarios**:

1. **Given** A owns post P, **When** B likes P, **Then** A receives an in-app notification that B liked the post (with avatar, like badge, time, and post thumb when media exists).
2. **Given** A owns post P, **When** B comments on P, **Then** A receives a notification that includes B’s identity and a short preview of the comment text when available.
3. **Given** A owns post P, **When** B shares P to B’s profile, **Then** A receives a notification that B shared the post.
4. **Given** B follows A, **When** the follow succeeds, **Then** A receives a follow notification with a clear follow-type badge; if A does not already follow B, A may see a Follow affordance on that card (per mockup).
5. **Given** A is the actor who performed the like/comment/share/follow, **When** the action completes, **Then** A does **not** receive a notification about their own action.
6. **Given** A has unread notifications, **When** A opens the Notifications screen, **Then** items are grouped into NEW (recent unread / newly arrived) and EARLIER, and All / Unread filters work as labeled.
7. **Given** A uses Mark all as read, **When** the action completes, **Then** unread indicators clear and the Unread filter shows an empty or zero-unread state.

---

### User Story 4 - Open a notification to the right place (Priority: P2)

Tapping a notification takes the member to the relevant post detail/comments context for like, comment, and share alerts, or to the actor’s profile for follow alerts.

**Why this priority**: Completes the mockup’s chevron/tap affordance; secondary to creating and listing notifications.

**Independent Test**: Tap each notification type and confirm navigation lands on post vs profile as specified without requiring a separate search.

**Acceptance Scenarios**:

1. **Given** a like, comment, or share notification for post P, **When** A taps it, **Then** A lands on a view of P (and comments context when the trigger was a comment).
2. **Given** a follow notification from B, **When** A taps it (or the primary content area), **Then** A lands on B’s profile.
3. **Given** A taps an unread notification, **When** navigation succeeds, **Then** that notification becomes read (or is marked read as part of the open action).

---

### User Story 5 - Reach Notifications from primary navigation (Priority: P2)

The existing bottom navigation Notifications destination opens this screen. The feed/profile flows remain usable; Share remains available on post actions.

**Why this priority**: Wiring into chrome is required for demo but depends on Stories 1–3 content.

**Independent Test**: From home feed, open Notifications tab; return; share a post; reopen profile and Notifications and confirm both surfaces updated.

**Acceptance Scenarios**:

1. **Given** a signed-in member, **When** they select Notifications in the bottom navigation, **Then** the Notifications screen matching the mockup structure appears.
2. **Given** the member is on Notifications, **When** they select Home or Profile, **Then** they return to those existing screens without losing session.

---

### Edge Cases

- Sharer loses access to the original post after sharing (visibility change, block future, deletion): profile share row remains safe; viewers who cannot access the original see restricted/unavailable presentation.
- Rapid duplicate Share taps: only one share per user–post pair; count increases at most once for that pair.
- Notification flood: list is paginated or incrementally loaded; UI remains responsive with dozens of items.
- Actor account deleted or avatar missing: notification still shows a readable fallback name/initials; no blank crash.
- Offline or temporary server failure on Share or on loading notifications: user sees a clear error/retry; no silent data loss of an already-confirmed local action beyond existing app offline rules for this feature (this feature assumes online for share confirm and notification fetch unless already covered elsewhere).
- Comment preview longer than the card allows: text is truncated with ellipsis; full comment remains on the post.
- Self-follow or self-notify: never create a notification for the acting user.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Signed-in users MUST be able to Share a post they are allowed to view.
- **FR-002**: Sharing MUST create a durable association between the sharer and the original post that is visible on the sharer’s profile to other signed-in viewers of that profile.
- **FR-003**: The original post’s share count MUST increase by one the first time a given user shares that post, and MUST NOT increase again for repeat shares by the same user of the same post.
- **FR-004**: Profile viewers MUST be able to open a shared item and view the original post when visibility rules still allow it; otherwise they MUST see a clear unavailable state.
- **FR-005**: Shared items on a profile MUST be visually distinguishable from posts authored by that profile owner.
- **FR-006**: The system MUST create in-app notifications for: like on my post, comment on my post, share of my post, and new follower of me.
- **FR-007**: The system MUST NOT notify a user about their own likes, comments, shares, or follows.
- **FR-008**: The Notifications screen MUST present: brand/header area, title “Notifications”, supporting subtitle about activity updates, All and Unread filters with counts or empty-safe labels, NEW and EARLIER groupings, and notification cards with actor avatar, type badge, message text, relative timestamp, optional post thumbnail, unread marker, and tap affordance.
- **FR-009**: Users MUST be able to mark a single notification as read (at least by opening it) and MUST be able to mark all as read from the screen actions.
- **FR-010**: Tapping a post-related notification MUST navigate to that post; tapping a follow notification MUST navigate to the follower’s profile.
- **FR-011**: Bottom navigation MUST open the Notifications screen for signed-in users.
- **FR-012**: Notification list MUST support loading more history when the user has more items than the first page.
- **FR-013**: Unauthenticated users MUST NOT share posts, view another user’s private notification list, or mutate read state.

### Key Entities

- **Post Share**: Links a sharer (user) to an original post; appears on the sharer’s profile; contributes to the post’s share count once per sharer–post pair.
- **Notification**: An in-app alert for a recipient about an actor’s social action (like, comment, share, follow), with read/unread state, creation time, optional reference to a post and/or actor, and display fields needed for the mockup card.
- **Notification Preferences** *(optional this feature)*: Not required for the first delivery; defaults are “all social interaction types on” for in-app.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a demo with two accounts, a share appears on the sharer’s profile for the second account within 5 seconds of a successful Share action under normal local network conditions.
- **SC-002**: 100% of first-time shares by a user on a given post increase that post’s displayed share count by exactly one; repeat share by the same user does not increase it again.
- **SC-003**: After like, comment, share, and follow actions by another user, the post owner (or followee) can open Notifications and see the corresponding items without manual refresh beyond opening the screen, within 5 seconds under normal local network conditions.
- **SC-004**: At least 90% of evaluator walkthrough attempts successfully: share → see on profile → trigger interactions → see notifications → open a notification to the correct destination.
- **SC-005**: Notifications screen visually matches the provided mockup’s structure (filters, NEW/EARLIER, card anatomy) closely enough that an evaluator can map each mockup region to the running app without explanation.
- **SC-006**: Users can mark all notifications as read in one action and afterward see zero unread indicators for previously listed items.

## Assumptions

- “Show that post in bio” means the shared post is listed on the sharer’s profile for other signed-in viewers, attributed as a share of the original post (not a full copy that becomes a new authored post).
- Existing like, comment, follow, and feed/profile surfaces remain the sources of interactions; this feature consumes those events for notifications and extends share so profile display works.
- In-app notification center only for this feature: no FCM/push token registration, no message-chat push, and no OS permission prompts.
- Mockup elements specific to forensic provenance (for example “C2PA Signed”, “Ledger #…”, deepfake forensic badges as notification types) are **out of scope** here; authenticity cues already on posts may still appear when opening the post.
- Mentions (`@` notifications) are out of scope unless already produced by an existing mention system (they are not assumed).
- Search and filter icons in the mockup header may be present as non-functional or simplified controls if full notification search is not required for the demo; All / Unread remain functional.
- “NEW” means recently arrived unread items (or items newer than a simple recency threshold); “EARLIER” holds the rest. Exact threshold may be “all currently unread in NEW, read items in EARLIER” for simplicity.
- Share of one’s own post is allowed and follows the same idempotent per-user–post rule.
- Online connectivity is required to confirm Share and to fetch/mark notifications in this feature.
- Bottom navigation already exposes a Notifications slot; this feature fills that destination with the real screen.
- Localization remains English UI copy consistent with the mockup and existing app.
