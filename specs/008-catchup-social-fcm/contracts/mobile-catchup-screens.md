# Mobile UI Contract: Catch-up Social + Push

**Feature**: `008-catchup-social-fcm`  
**Language**: English UI only

## Screens / surfaces

### 1. Create / compose post (extend)

- Support image **and** video pick.
- Show duration; block videos &gt; 30 s with clear copy (`VIDEO_DURATION_EXCEEDED` friendly message).
- Text field optional when media attached; disable/send reject when neither text nor media.
- Visibility picker PUBLIC | FOLLOWERS (default PUBLIC).
- Offline: save pending on feed with visible pending/failed state; no second “send” required after reconnect.

### 2. Post detail / own-post actions

- Author-only **Edit** → sheet/screen: text + visibility only; no media replace UI.
- Author-only **Delete** → confirm → remove from feed/detail.
- Non-authors: no edit/delete affordances (server still enforces).

### 3. User search

- Entry: posts search icon (or dedicated Search route under app tabs) → search field.
- Debounced query; results show avatar, display name, username, bio.
- Tap → existing profile route.
- Empty query → empty/guidance state (not full user dump).

### 4. Comments sheet (extend)

- Own comments: Edit / Delete actions.
- Edit: inline or modal; empty content rejected.
- Others’ comments: no mutate actions.

### 5. Push permission + routing

- After login (or first session needing push): request OS notification permission when appropriate.
- Register token with backend; revoke on logout.
- Notification response:
  - Message push → open conversation thread by `conversationId`.
  - Social like/comment push → open post detail by `postId`.
- No in-app preference toggles for push types.

### 6. Pending post chrome

- Author feed shows queued / sending / failed badges on own pending posts.
- Failed: Retry action.
- Other accounts on device never see these items.

## Out of UI scope

- Notification settings toggles.
- Call push UI.
- Deepfake controls.
- Replacing media on edit.
