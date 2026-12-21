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
| Calls | `@livekit/react-native` | `@livekit/components-react` | The native SDK has no browser build, and takes its hooks from this package |
| Model | onnxruntime-react-native | onnxruntime-web | Same ONNX file |
| Face detection | ML Kit | YuNet on onnxruntime-web | ML Kit has no browser version; YuNet is 233 KB and needs no second runtime, unlike MediaPipe. Boxes differ, so scores must be compared |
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
| `onnxruntime-web` | 1.24.3 | Runs the deepfake and face models in the browser; same version as on the phone | MIT |
| `@livekit/components-react` | 2.9.26 | Call room and video in the browser; already installed by `@livekit/react-native` | Apache-2.0 |
| `@playwright/test` | 1.66.1 (tests only) | Browser tests in Chromium, Firefox and WebKit | Apache-2.0 |
| `fake-indexeddb` | 6.2.9 (tests only) | Runs the local store tests on IndexedDB in Jest | Apache-2.0 |

The YuNet model file (`face_detection_yunet_2023mar.onnx`, OpenCV Zoo, MIT) is in `assets/models`.

Later steps list their own packages here before installing them.

## Constitution check (2.0.0)

| Principle | Result | Evidence |
| --- | --- | --- |
| I Phase gates | Exception | Owner asked for Phase 17 before Phase 15 (Large model) and 16 are complete; each step stops for confirmation |
| II Layering | Pass | Only `infrastructure` and one screen have `.web` versions |
| III Stack | Pass | Amended in 2.0.0 |
| IV Offline first | Open | Step 4 |
| V Security | Open | Step 2; until then the session is kept in memory only |
| VI Deepfake | Pass | Same model and thresholds as the phone; scores compared below |
| VII Tests first | Pass so far | Web platform tests |
| VIII Quality | Pass | Type-check, lint, format |
| IX Performance | Pass | Measured below |
| X Documentation | Pass | This folder, ARCHITECTURE.md, README.md |
| XI Agent conduct | Pass | Dependencies and scope approved 2026-12-21 |

## Browser and phone scores (T051, FR-010)

Nine DFDC clips of 10 s, 1920x1080. Phone: Galaxy S23, `models/results/phone_latency_s23.json`.
Browser: Edge on a Windows laptop, through the deepfake screen, 2026-12-22. A face was found in all
16 frames everywhere.

| Clip | Label | Phone | Browser |
| --- | --- | --- | --- |
| aevrfsexku | fake | 79% Fake | 83% Fake |
| adohikbdaz | fake | 80% Fake | 85% Fake |
| aczrgyricp | fake | 75% Fake | 85% Fake |
| acxnxvbsxk | fake | 52% Uncertain | 67% Fake |
| abqwwspghj | fake | 49% Uncertain | 68% Fake |
| acqfdwsrhi | fake | 55% Uncertain | 57% Uncertain |
| aapnvogymq | fake | 47% Uncertain | 40% Uncertain |
| acifjvzvpm | fake | 8% Real | 8% Real |
| aelfnikyqj | real | 3% Real | 3% Real |

Seven of nine verdicts are the same. The other two go from Uncertain to Fake, which is their label;
none goes between Real and Fake. The owner decided on 2026-12-22 to reuse the phone's model and
thresholds without recalibration. Only one clip here is real, so this does not show how often the
browser calls a real clip fake. A check took 7 to 11 s, against 15 to 26 s on the phone.

## Browsers, size and load time (T061, SC-004)

Checked 2026-12-22 on Windows with Edge and Playwright 1.66.1.

| Flow | Edge / Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| Sign-up, reload, sign-out, posts, chat | Pass | Pass | Pass |
| Photo post through Cloudinary, deepfake check of that photo | Pass | Pass | Pass |
| Deepfake check of clip aevrfsexku (phone: 79%) | 80%, 8 s | 77%, 17 s | Not checked: this WebKit build plays no video |
| Calls | Pass (Edge) | Not checked | Not checked |

Google Chrome 159 passes every flow in the table, calls included; clip aevrfsexku was scored there too.
The owner decided on 2026-12-22 that Safari on a Mac or an iPhone need not be checked.

The sign-in page loads 2.1 MB uncompressed: 2.5 s on 10 Mbit/s with 40 ms delay, 1.1 s the next time.
Render's edge compresses responses, which makes the scripts about a quarter of that size. The deepfake
model and its runtime (28 MB) load only when a check starts.

## Risks

- **Session change touches the live app.** Existing rows become `MOBILE`, so signed-in phones stay
  signed in.
- **The host may sleep when idle**, so the first page load can be slow when the server serves the
  web files.
