# Quickstart Validation: `008-catchup-social-fcm`

Validate the catch-up feature end-to-end after implementation. Prefer two physical devices for push (one Android, one iOS).

## Prerequisites

- Backend env: database, Cloudinary, session secrets; push sender credentials (Expo access token and/or Firebase admin) per [research.md](./research.md).
- Mobile: Expo **development build** with notification entitlements (EAS FCM + APNs). Expo Go is insufficient for reliable dual-OS push.
- Seed or register accounts **A** and **B** (follow edge as needed for DMs).
- Contracts: [posts-catchup.openapi.yaml](./contracts/posts-catchup.openapi.yaml), [users-search.openapi.yaml](./contracts/users-search.openapi.yaml), [devices-push.openapi.yaml](./contracts/devices-push.openapi.yaml).

## Run (local)

```bash
# Backend
cd TrueSeeBE
npm ci
npx prisma migrate deploy
npm run start:dev

# Mobile (separate terminals / machines as needed)
cd TrueSeeFE
npm ci
npx expo start --dev-client
```

Run backend integration tests for this feature’s suites once added (posts edit/delete, video, idempotency, comments, search, push-tokens).

## Validation scenarios (owner order)

### 1. Edit / delete post

1. As A, create a text (or image) post online.
2. Edit text and visibility → B sees update if still allowed.
3. Attempt edit/delete as B → rejected.
4. Delete as A → gone from feed/detail for A and B.
5. Confirm edit UI cannot replace media.

**Expect**: SC-001.

### 2. Video post ≤ 30 s

1. As A, attach ≤30 s video, optional empty text, publish.
2. B (allowed) plays video on feed/detail.
3. Attempt &gt;30 s → rejected before publish; error uses stable duration code.

**Expect**: SC-002.

### 3. Offline post sync

1. Airplane mode as A → create text post (and separately a media post) → appears pending on A’s feed.
2. Force-close → relaunch → still pending.
3. Restore network → auto-sync ≤30 s; exactly one server post per `clientPostId`.
4. Login as B on same device → no A pending posts.
5. FOLLOWERS visibility survives offline create → sync.

**Expect**: SC-003, SC-004.

### 4. User search

1. As A, open search; type partial username/display name (debounced).
2. Results show username, display name, avatar, bio within ~2 s.
3. Confirm no forbidden post bodies in payload; empty query does not dump all users.

**Expect**: SC-005.

### 5. Edit / delete comment

1. As A, comment on visible post; edit text; delete.
2. As B, attempt edit/delete of A’s comment → fail.

**Expect**: SC-006.

### 6. Phase 11 confirmation

Run [contracts/phase11-confirmation.md](./contracts/phase11-confirmation.md) fully; remediate; write confirmation report.

**Expect**: SC-007.

### 7. Real push (Android **and** iOS)

1. Grant notification permission; confirm token registered (`POST /devices/push-tokens`).
2. Background app on recipient device; peer sends DM (and separately a group message if available) → **system** push arrives; tap opens conversation.
3. Peer likes/comments on recipient’s post → system push; tap opens **post detail**.
4. Actor does not receive push for own actions.
5. Logout → revoke; further pushes for that account on that device stop.
6. Repeat message + social push demos on the **other** OS.

**Expect**: SC-008, SC-009, SC-010.

## Done when

- All scenarios above pass.
- CI green for new tests.
- OpenAPI / `.env.example` / `ARCHITECTURE.md` updated for new env vars and modules.
- Phase 11 confirmation report filed.
