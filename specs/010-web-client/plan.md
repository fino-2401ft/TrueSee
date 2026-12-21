# Implementation Plan: Web Client

**Branch**: `feat/web-client` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Approach

Domain, application and most of presentation are reused. Browser differences sit behind
`AppPlatform`, with `platform.ts` for phones and `platform.web.ts` for browsers.

| Part | Phone | Web | Reason |
| --- | --- | --- | --- |
| Session | SecureStore | HttpOnly cookie + memory | Scripts cannot read the refresh token |
| Local data | expo-sqlite | IndexedDB | expo-sqlite on the web needs cross-origin isolation headers, which complicate loading Cloudinary media |
| Upload | React Native file parts | `Blob` | Browsers cannot send `{ uri, type, name }` |
| Calls | `@livekit/react-native` | `livekit-client` | The native SDK has no browser build |
| Model | onnxruntime-react-native | onnxruntime-web | Same ONNX file |
| Face detection | ML Kit | MediaPipe | Boxes differ, so scores must be compared |
| Push | FCM | none; Socket.IO while open | Web Push is out of scope |

## Backend changes (step 2)

- `AuthSession.clientType` (`MOBILE` default, `WEB`), with a Prisma migration.
- `replaceSessions` revokes sessions of the same client type and deletes push tokens only for
  `MOBILE`.
- Web refresh reads the cookie; responses to the web never contain the refresh token.
- CORS allowlist from the environment, used by REST and by the `/chat` gateway, which accepts any
  origin today.
- `conversation:read` to `user:{id}` when a conversation is read (step 4).

## New dependencies

| Package | Version | Purpose | License |
| --- | --- | --- | --- |
| `react-dom` | 19.3.0 | Renders React in the browser; same version as `react` | MIT |
| `react-native-web` | ~0.21.4 | React Native components in the browser; version set by Expo SDK 58 | MIT |
| `@expo/metro-runtime` | ~58.0.17 | Metro web runtime, required by Expo Router | MIT |
| `fake-indexeddb` | 6.2.9 (tests only) | Runs the local store tests on IndexedDB in Jest | Apache-2.0 |

Later steps list their own packages here before installing them.

## Constitution check (2.0.0)

| Principle | Result | Evidence |
| --- | --- | --- |
| I Phase gates | Exception | Owner asked for Phase 17 before Phase 15 (Large model) and 16 are complete; each step stops for confirmation |
| II Layering | Pass | Only `infrastructure` and one screen have `.web` versions |
| III Stack | Pass | Amended in 2.0.0 |
| IV Offline first | Open | Step 4 |
| V Security | Open | Step 2; until then the session is kept in memory only |
| VI Deepfake | Open | Step 6; unavailable until then, no fake results |
| VII Tests first | Pass so far | Web platform tests |
| VIII Quality | Pass | Type-check, lint, format |
| IX Performance | Open | Bundle size and load time are measured in step 7 |
| X Documentation | Pass | This folder, ARCHITECTURE.md, README.md |
| XI Agent conduct | Pass | Dependencies and scope approved 2026-12-21 |

## Risks

- **Session change touches the live app.** Existing rows become `MOBILE`, so signed-in phones stay
  signed in.
- **A web-only member looks reachable for calls** once the socket connects. Before step 5 the server
  must not count web sockets as able to answer.
- **The host may sleep when idle**, so the first page load can be slow when the server serves the
  web files.
