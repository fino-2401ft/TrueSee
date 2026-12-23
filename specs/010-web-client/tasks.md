# Tasks: Web Client

Each step ends with a report and waits for the owner.

## Step 1: Web shell (US1)

- [X] T001 Amend `prd.md` (1.4) and the constitution (2.0.0)
- [X] T002 Add `react-dom`, `react-native-web` and `@expo/metro-runtime`
- [X] T003 Move native adapters behind `AppPlatform` (FR-001)
- [X] T004 Add `platform.web.ts`, `pushNotifications.web.ts` and `CallScreen.web.tsx` (FR-009)
- [X] T005 Limit the width of the sign-in and sign-up forms
- [X] T006 Test that the web platform loads without native modules
- [X] T007 Install the Android app from this branch and check sign-in, chat, a call and the deepfake check; done on a Galaxy S22 Ultra (Android 16) against a local server. Found and fixed: on Wi-Fi with broken IPv6 remote pictures stayed empty (`modules/truesee-network`)

## Step 2: Sessions on two devices (US2)

- [X] T010 Integration tests: phone and web sessions side by side, same type replaced, push token kept (FR-002, FR-003)
- [X] T011 `AuthSession.clientType` and migration
- [X] T012 Refresh cookie and CSRF protection, with tests (FR-004)
- [X] T013 CORS allowlist for REST and Socket.IO, with tests (FR-005)
- [X] T014 Web session store and refresh with one tab at a time (FR-007)
- [X] T015 Serve the web build from NestJS

## Step 3: Social features (US3)

- [X] T030 IndexedDB store with the same tests as the SQLite contract (FR-006); moved from step 4, because the feed and stories read it
- [X] T020 Browser media picker and Blob upload
- [X] T021 Shared confirm and notice dialogs (`Alert.alert` shows nothing on the web)
- [X] T022 Wide layout with a side bar
- [X] T023 Check feed, posts, comments, profiles, search, stories and notifications

## Step 4: Chat and offline (US4)

- [X] T031 One tab drains the queue (FR-007)
- [X] T032 `conversation:read` event and client handling (FR-008)
- [X] T033 End-to-end check: offline message, two devices, no duplicate (SC-003)

## Step 5: Calls (US5)

- [X] T040 Browser call screen
- [X] T041 Stop ringing on the other device; checked between two browsers and between a browser and a real phone, with the app open and closed

## Step 6: Deepfake check (US6)

- [X] T050 Browser frames, face crop and ONNX scoring
- [X] T051 Compare scores with the mobile pipeline (FR-010); results in plan.md

## Step 7: Release

- [X] T060 Web build in CI and Playwright smoke tests (SC-001); the same steps pass locally, the CI job itself runs after the first push
- [X] T061 Browser matrix, bundle size and load time (SC-004); results in plan.md
- [X] T062 Deploy and update the documentation; live at https://truesee.vercel.app since 2026-12-22, checked in Google Chrome (sign-in, chat, video call, deepfake). Google Chrome 159 passes the main flows and calls; Safari is not needed (owner, 2026-12-22)
