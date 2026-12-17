# Feature Specification: Roadmap Phase 4 — Follow / Unfollow

**Feature Branch**: `004-user-follow`

**Created**: 2026-11-29

**Status**: Draft

**Input**: User description: "Okay profile is done, do next phase"

**Roadmap Phase**: 4 of 16 — Follow (`prd.md` §13 "Phase 4", §14 "Phase 4";
`prd.md` FR-SOC-08). Next phase (5 — Text posts & feed) MUST NOT start until this phase's
exit criteria are met and the owner confirms.

**Prerequisite**: Roadmap Phase 3 (User Profile) exit criteria are met. The owner initiated
this specification after confirming profile work is done, which is treated as confirmation to
begin Phase 4 planning.

## User Scenarios & Testing *(mandatory)*

Phase 4 adds one-way, instant follow relationships between completed profiles. Actors are the
**mobile end user** (follower), a **second signed-in user** (followee / list viewer), the
**developer** verifying protected follow capabilities, and the **capstone evaluator**.

Posts and feed filtering are **out of scope** for this phase; Phase 4 only establishes the
follow graph and profile/list surfaces that Phase 5 will use for `FOLLOWERS` visibility.

### User Story 1 - Follow and unfollow another user (Priority: P1)

A signed-in user with a completed profile opens another user's profile, sees whether they
already follow that person, taps Follow, and the relationship takes effect immediately with no
approval step. They can Unfollow later. Self-follow is blocked. Repeating Follow when already
following does not create a second relationship.

**Why this priority**: Instant one-way follow is the entire Phase 4 exit criterion
(`prd.md` FR-SOC-08; §13 Phase 4). Without it, later `FOLLOWERS` posts and social features
cannot work.

**Independent Test**: With two completed profiles A and B, as A open B's profile; Follow; confirm
status shows following and B's follower count increased by one; Follow again and confirm still a
single relationship; Unfollow and confirm status and counts revert; as A attempt to follow A and
confirm rejection.

**Acceptance Scenarios**:

1. **Given** signed-in users A and B with completed profiles, and A does not follow B, **When** A
   opens B's profile, **Then** A sees Follow (not Unfollow), B's follower and following counts,
   and that A is not currently following B.
2. **Given** A is viewing B's profile and is not following B, **When** A taps Follow, **Then**
   the follow takes effect immediately (no pending/approval state), the control switches to
   Unfollow, and B's follower count increases by one on the next read.
3. **Given** A already follows B, **When** A taps Follow again (or repeats the follow action),
   **Then** the system still reports that A follows B and does not create a duplicate
   relationship.
4. **Given** A follows B, **When** A taps Unfollow, **Then** the relationship ends immediately,
   the control returns to Follow, and B's follower count decreases by one on the next read.
5. **Given** A is signed in, **When** A attempts to follow themselves, **Then** the action is
   rejected with a stable error and no relationship is stored.
6. **Given** A is not signed in (or the session is invalid), **When** any follow/unfollow or
   follow-list action is attempted, **Then** it is rejected as unauthenticated.

---

### User Story 2 - See follower / following counts on profiles (Priority: P1)

On any signed-in user's profile (self or other), the app shows how many people follow them and
how many they follow. Counts stay consistent with list membership after follow/unfollow.

**Why this priority**: PRD exit criteria require visible follower and following counts on
profiles (`prd.md` §13 Phase 4; FR-SOC-08).

**Independent Test**: Start with zero follows between A and B; as A follow B; reopen both
profiles and confirm B's followers = 1 and A's following = 1; unfollow and confirm both return
to prior values.

**Acceptance Scenarios**:

1. **Given** a completed profile with no followers and no following, **When** any signed-in user
   opens that profile, **Then** follower count and following count both show zero (or an
   equivalent empty presentation).
2. **Given** A follows B (and no other relationships), **When** either user opens B's profile,
   **Then** B's follower count is 1; **When** either opens A's profile, **Then** A's following
   count is 1.
3. **Given** A unfollows B, **When** profiles are refreshed, **Then** counts match the remaining
   relationships (no stale inflated totals).
4. **Given** A views B's profile, **When** the profile loads, **Then** it includes a clear
   indicator of whether A currently follows B (in addition to raw counts).

---

### User Story 3 - Browse paginated follower and following lists (Priority: P2)

From a profile, a signed-in user opens that user's Followers list or Following list, sees
identity fields for each person (username, display name, avatar at minimum), and can load more
pages when the list is long.

**Why this priority**: Required by FR-SOC-08 and Phase 4 exit criteria, but secondary to the
core follow/unfollow action and counts.

**Independent Test**: Create enough follows to exceed one page; open Followers and Following for
a user; confirm first page loads; load next page; confirm no duplicates across pages and that
list entries match who actually follows / is followed.

**Acceptance Scenarios**:

1. **Given** user B has at least one follower, **When** a signed-in user opens B's Followers
   list, **Then** each entry shows enough identity to recognize the person (username, display
   name, avatar) and the list is ordered in a stable, documented way (newest follow first unless
   clarified otherwise).
2. **Given** user A follows at least one person, **When** a signed-in user opens A's Following
   list, **Then** those people appear with the same identity fields.
3. **Given** a list longer than one page, **When** the viewer requests the next page, **Then**
   they receive the next distinct set of users (cursor/page token), not a full dump of the
   entire graph in one response.
4. **Given** a user with an empty Followers or Following list, **When** the list is opened,
   **Then** an empty state is shown (not an error).
5. **Given** the viewer is not signed in, **When** they attempt to open either list, **Then**
   access is denied.

---

### User Story 4 - Reach another user's profile to follow them (Priority: P2)

From the authenticated app, a user can open another completed profile by user id (deep link /
known id from Phase 3 get-user) so Follow is usable before search exists (search is Phase 9).

**Why this priority**: Without a way to open another profile, Follow cannot be demonstrated on
device even if APIs work. Full user search remains Phase 9.

**Independent Test**: From Home (or Profile), navigate to another known user id's profile
screen; confirm Phase 3 public fields plus Phase 4 counts/follow control appear.

**Acceptance Scenarios**:

1. **Given** signed-in user A knows user B's id, **When** A opens B's profile screen, **Then** A
   sees B's username, display name, avatar, bio (Phase 3), follower/following counts, follow
   state, and Follow/Unfollow.
2. **Given** A opens their own profile via the same "user by id" route, **When** the screen
   loads, **Then** Follow/Unfollow is not offered for self (edit profile remains the path for
   own identity).
3. **Given** the target user id does not exist, **When** A opens that profile, **Then** a clear
   not-found state is shown.

---

### Edge Cases

- Follow when already following: idempotent success (already following), no duplicate row.
- Unfollow when not following: idempotent success (not following), counts unchanged.
- Target user missing or deactivated: stable not-found (or equivalent) error; no relationship.
- Self-follow: stable validation/forbidden error.
- Concurrent follow/unfollow from two sessions of the same user: final state is consistent; at
  most one relationship row for the pair.
- Extremely large follower lists: pagination remains usable; client never requires loading the
  full list to show the first page.
- Offline follow/unfollow: rejected or surfaced as unreachable (Phase 4 is online-only; no
  offline follow queue).
- Profile still incomplete (missing username/display name): follow actions remain available only
  for signed-in users who already passed the Phase 3 gate (incomplete accounts cannot use the
  main app shell).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Signed-in users MUST be able to follow another user with a single action that
  takes effect immediately with no approval or pending state.
- **FR-002**: Signed-in users MUST be able to unfollow a user they currently follow, with
  immediate effect.
- **FR-003**: The system MUST reject attempts to follow oneself with a stable, documented error.
- **FR-004**: For any pair (follower, following), the system MUST store at most one follow
  relationship (unique pair).
- **FR-005**: Repeating follow when already following MUST NOT create a second relationship;
  the client still observes "following" status.
- **FR-006**: Unfollow when not following MUST NOT error as a hard failure for normal clients;
  resulting state is "not following".
- **FR-007**: Profiles of completed users MUST expose follower count, following count, and
  whether the current viewer follows that user.
- **FR-008**: Signed-in users MUST be able to open paginated Followers and Following lists for a
  user id, each entry showing username, display name, and avatar (bio optional on list rows).
- **FR-009**: Follow and list capabilities MUST require authentication; unauthenticated callers
  receive a stable unauthenticated error.
- **FR-010**: Follow/unfollow MUST NOT alter any post visibility field (no post model changes in
  this phase; when posts exist later, stored `visibility` values remain unchanged by follow
  actions).
- **FR-011**: The mobile app MUST provide UI to view another user's profile (by id), follow /
  unfollow, see counts, and open Followers / Following lists.
- **FR-012**: Own-profile views MUST show follower/following counts but MUST NOT offer a Follow
  control targeting self.
- **FR-013**: Phase 4 MUST NOT implement posts, feed, likes, comments, or user search (those
  remain later phases). Establishing the follow graph is sufficient for Phase 4 exit.

### Key Entities

- **Follow relationship**: Directed edge from follower → following; created timestamp; unique on
  the pair; follower ≠ following.
- **Profile summary (viewer-aware)**: Existing public profile fields plus followerCount,
  followingCount, and isFollowedByMe (relative to the authenticated viewer).
- **Follow list page**: Ordered page of profile summaries for followers or following of a given
  user, with a cursor/token for the next page when more exist.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With two completed accounts, a user can follow the other in one tap and see
  following status update on the profile without leaving the screen (or after one refresh),
  within a few seconds on a normal connection.
- **SC-002**: Unfollow reverses SC-001: status and counts return to the pre-follow values on
  the next profile/list read.
- **SC-003**: Attempting to follow oneself always fails with a clear error and never creates a
  relationship (100% of attempts in acceptance testing).
- **SC-004**: Performing follow twice on the same pair never yields two relationships (verified
  by counts and list membership).
- **SC-005**: Follower and following lists support at least two pages in acceptance testing
  without duplicate user ids across consecutive pages.
- **SC-006**: Unauthenticated follow, unfollow, and list requests are denied in 100% of
  acceptance cases.
- **SC-007**: Capstone / owner can demonstrate follow, unfollow, counts, and both lists on a
  physical device using two accounts (search not required; open profile by known id).

## Assumptions

- Phase 3 profile fields (username, display name, avatar, bio) and the blocking completion gate
  remain as shipped; only completed profiles are reachable in the authenticated shell.
- Opening another user by id is enough for Phase 4 demos; user search ships in Phase 9.
- End-to-end proof that follow unlocks `FOLLOWERS` posts is deferred to Phase 5 (posts/feed).
  Phase 4 guarantees the relationship is immediate, one-way, and queryable for that future
  authorization.
- Follow/unfollow is online-only in Phase 4 (no offline outbox for social edges).
- List default order is newest relationship first.
- Page size is a reasonable server default (e.g. tens of users per page), documented in plan /
  contracts; clients use opaque cursors.
- Deactivated/banned users are out of scope unless already modeled; missing users return
  not-found.
- No friend requests, mutual-follow requirements, or follow approvals (explicitly out of product
  scope per `prd.md`).
- Chat and calls do not depend on follow (per product rules); Phase 4 does not gate messaging.
