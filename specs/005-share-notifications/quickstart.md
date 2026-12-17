# Quickstart Validation: Share Post to Profile & In-App Notifications

**Feature**: `specs/005-share-notifications` | **Date**: 2026-12-03  
**Contracts**: [shares-notifications.openapi.yaml](./contracts/shares-notifications.openapi.yaml), [mobile-share-notifications-screens.md](./contracts/mobile-share-notifications-screens.md)  
**Data model**: [data-model.md](./data-model.md)

## Prerequisites

- PostgreSQL running; backend env configured (see repo `.env.example`).
- Two demo users with completed profiles (seed or register), e.g. A and B.
- At least one visible post authored by A that B can view.
- Mobile dev client installed; `adb reverse` for API/Metro if using USB.

## Setup

```powershell
cd TrueSeeBE
npm install
npx prisma migrate deploy
npm run prisma:seed
npm run start:dev
```

```powershell
cd TrueSeeFE
npm install
adb reverse tcp:3000 tcp:3000
adb reverse tcp:8081 tcp:8081
npx expo run:android
```

## Automated checks (after implementation)

```powershell
cd TrueSeeBE
npm run test
npm run test:integration
```

```powershell
cd TrueSeeFE
npm run typecheck
npm test
```

Expect green suites covering share idempotency, profile shares visibility, notification create-on-interaction, list/filter/mark-read, and auth denial.

## Manual walkthrough (two accounts)

### 1. Share to profile

1. Sign in as **B**. Open feed; find post **P** by **A**.
2. Tap **Share**. Confirm success (count +1 on first share).
3. Tap **Share** again on **P**. Count must stay the same.
4. Open **B**’s profile (as B or as A). Confirm **P** appears under Shares with share attribution.
5. As **A**, open that shared item and confirm original content loads.
6. Optional: make **P** followers-only without follow relationship and confirm restricted presentation for unauthorized viewers.

### 2. Notifications from interactions

1. Sign in as **B**. Like **P**, comment on **P**, share **P** (if not already), and follow **A** (if not following).
2. Sign in as **A**. Open BottomNav **Notifications** (must not land on Home).
3. Confirm cards for like, comment, share, and follow with correct badges and unread dots.
4. Confirm **All** / **Unread** and **NEW** / **EARLIER** grouping.
5. Tap comment notification → lands on post/comments; notification becomes read.
6. Tap follow notification → lands on **B**’s profile.
7. Use **Mark all as read** → unread indicators clear; Unread filter empty/zero.

### 3. Self-action silence

1. As **A**, like or comment on own post **P**.
2. Open Notifications — no new self-notification for that action.

## Expected outcomes

| Check | Pass criteria |
| --- | --- |
| SC-001 | Share visible on sharer profile within ~5 s for second account |
| SC-002 | First share +1 count; repeat share no further bump |
| SC-003 | Interaction notifications visible after opening Notifications within ~5 s |
| SC-005 | Screen maps to mockup regions without explanation |
| SC-006 | Mark all as read clears unread UI |

## Out of scope during validation

- OS push notifications / FCM
- Chat message alerts
- Forensic ledger badges on notification cards
