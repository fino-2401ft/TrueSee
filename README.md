# TrueSee — Offline-First Social Messaging & On-Device Deepfake Detection

[![TrueSee CI](https://github.com/fino-2401ft/TrueSee/actions/workflows/ci.yml/badge.svg)](https://github.com/fino-2401ft/TrueSee/actions/workflows/ci.yml)
![React Native](https://img.shields.io/badge/React_Native-0.88-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![Expo SDK 58](https://img.shields.io/badge/Expo_SDK-58-1B1F23?style=flat-square&logo=expo&logoColor=white)
![NestJS 12](https://img.shields.io/badge/NestJS-12_(ESM)-E0234E?style=flat-square&logo=nestjs&logoColor=white)
![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL-18_(Prisma_7)-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-007ACC?style=flat-square&logo=typescript&logoColor=white)
![ONNX Runtime](https://img.shields.io/badge/ONNX_Runtime-B0--mix_16MB-005CED?style=flat-square)
![SQLite WAL](https://img.shields.io/badge/SQLite-WAL_Offline--First-003B57?style=flat-square&logo=sqlite&logoColor=white)

**TrueSee** is a cross-platform mobile social networking and messaging application (**React Native 0.88 + Expo SDK 58 Dev Client + NestJS 12 + PostgreSQL 18**) with **privacy-preserving on-device deepfake awareness**. It combines per-post visibility (`PUBLIC` / `FOLLOWERS`), 24-hour stories, 1-1 and group realtime chat, LiveKit WebRTC voice/video calls, Firebase Cloud Messaging push notifications, **Offline-First SQLite WAL persistence with UUID idempotent sync**, and an **offline EfficientNet-B0 ONNX deepfake check** (`truesee_b0.onnx`, `16.03 MB`) that analyzes short videos and post media directly on the phone without uploading private clips by default.

---

## App Screenshots (Real Android Device)

| Sign In | Sign Up | Newsfeed & Stories | Create Post (Per-Post Privacy) |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/01_sign_in.png" width="175" alt="TrueSee Sign In" /> | <img src="docs/screenshots/02_sign_up.png" width="175" alt="TrueSee Sign Up" /> | <img src="docs/screenshots/03_newsfeed_stories.png" width="175" alt="TrueSee Newsfeed and Stories" /> | <img src="docs/screenshots/04_create_post.png" width="175" alt="TrueSee Create Post" /> |

| User Profile | Messenger Chats | Direct Chat & Calls | Notifications |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/05_profile.png" width="175" alt="TrueSee User Profile" /> | <img src="docs/screenshots/06_chats_list.png" width="175" alt="TrueSee Messenger Chats" /> | <img src="docs/screenshots/07_direct_chat.png" width="175" alt="TrueSee Direct Chat" /> | <img src="docs/screenshots/08_notifications.png" width="175" alt="TrueSee Notifications" /> |

---

## Product & Engineering Traceability Matrix (SDD)

Built using **Spec-Driven Development (SDD)** (`specs/` + `.specify/`), covering **Roadmap Phases 1–15**:

| Artifact Pillar | Repository Path | Scope & Verification |
| :--- | :--- | :--- |
| **Constitution** | [`.specify/memory/constitution.md`](./.specify/memory/constitution.md) | Project invariants, security defaults, liveness endpoint rule. |
| **Product Requirements** | [`prd.md`](./prd.md) | End-to-end functional scope, privacy rules, and acceptance criteria. |
| **System Architecture** | [`ARCHITECTURE.md`](./ARCHITECTURE.md) | 4-layer Clean Architecture contract, auth session model, SQLite WAL sync, calls, and deepfake pipeline. |
| **Deepfake Model Strategy** | [`docs/deepfake-model-strategy.md`](./docs/deepfake-model-strategy.md) | On-device Small (`B0-mix`) + consented Server Large fallback design. |
| **ML Training & Export** | [`models/README.md`](./models/README.md) | Dataset evaluation (`140k StyleGAN`, `FF++ C23`, `DFDC`), calibration thresholds, and ONNX FP32 export. |
| **Spec 001: Foundation** | [`specs/001-local-foundation/spec.md`](./specs/001-local-foundation/spec.md) | Monorepo layout, PostgreSQL 18, logging redaction, `/api/v1/health`. |
| **Spec 002: User Auth** | [`specs/002-user-auth/spec.md`](./specs/002-user-auth/spec.md) | Argon2id password hashing, SHA-256 opaque tokens, refresh rotation, single active session. |
| **Spec 003: Profile & Avatar** | [`specs/003-user-profile/spec.md`](./specs/003-user-profile/spec.md) | Profile editing, Cloudinary signed avatar upload. |
| **Spec 004: Follow Graph** | [`specs/004-user-follow/spec.md`](./specs/004-user-follow/spec.md) | One-way follow/unfollow and follower/following lists. |
| **Spec 005: Shares & Notifs** | [`specs/005-share-notifications/spec.md`](./specs/005-share-notifications/spec.md) | Likes, comments, shares, and in-app notifications. |
| **Spec 006: Messenger & Group** | [`specs/006-messenger-group-chat/spec.md`](./specs/006-messenger-group-chat/spec.md) | Direct & group chat, Socket.IO `/chat`, delivery/read receipts, offline SQLite queue. |
| **Spec 007: Voice/Video Calls** | [`specs/007-voice-video-calls/spec.md`](./specs/007-voice-video-calls/spec.md) | 1-1 LiveKit WebRTC calls, short-lived Room JWT (`15m`), 20s ring timeout, call history. |
| **Spec 008: Catch-Up & FCM** | [`specs/008-catchup-social-fcm/spec.md`](./specs/008-catchup-social-fcm/spec.md) | Cursor catch-up sync, user search, stories, and native Android FCM push (`truesee-push`). |
| **Automated CI Pipeline** | [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) | Parallel `backend` (`postgres:18-alpine`, migrations ×2, unit + integration tests) & `mobile` jobs. |

---

## Clean Architecture (Mobile — `TrueSeeFE`)

This repository holds two independent npm projects (`TrueSeeBE/` and `TrueSeeFE/`). The mobile app enforces a strict **inward-dependency Clean Architecture** across four layers, wired exclusively at the composition root (`TrueSeeFE/app/_layout.tsx`):

| Layer | Folder | Responsibility | Allowed Imports |
| --- | --- | --- | --- |
| **Domain** | `src/domain/` | Pure TypeScript entities, validation rules, deepfake thresholds (`Real < 0.09`, `Fake > 0.61`), sync retry policy | Nothing outside `domain` (**zero React / Expo / UI / SDK imports**) |
| **Application** | `src/application/` | Use cases (auth, posts, stories, chat, calls, deepfake detection, unified `syncRunner`) + Zustand auth store | `domain` |
| **Infrastructure** | `src/infrastructure/` | REST APIs, Socket.IO client, `expo-sqlite` (WAL), `SecureStore`, Cloudinary signed uploads, ML Kit face cropper, ONNX Runtime, FCM bridge | `domain` |
| **Presentation** | `src/presentation/` + `src/theme/` | Screens, reusable UI, automatic Light/Dark design tokens (`useColors`, `useThemedStyles`) | `domain`, `application` types |

```text
TrueSee/
├── .github/workflows/ci.yml   # Dual-job CI quality gate (backend + mobile)
├── docker-compose.yml         # Local PostgreSQL 18 (truesee + truesee_test)
├── models/                    # Training, calibration, DFDC eval & ONNX export
├── TrueSeeBE/src/             # NestJS 12 (ESM): auth, users, follows, posts, stories,
│                              # conversations, messages, realtime, notifications, devices, calls, uploads, health
└── TrueSeeFE/
    ├── app/                   # Expo Router routes; _layout.tsx is the composition root
    ├── assets/models/         # On-device EfficientNet-B0 ONNX model (truesee_b0.onnx)
    ├── modules/truesee-push/  # Local native Android module (FCM background calls/messages)
    └── src/
        ├── domain/            # Pure business types & rules (0 UI/SDK imports)
        ├── application/       # Use cases & offline sync orchestration
        ├── infrastructure/    # Network, SQLite WAL, SecureStore, ML Kit & ONNX adapters
        ├── presentation/      # React Native screens & components
        └── theme/             # Automatic Light / Dark design tokens
```

---

## Quantitative On-Device Deepfake Benchmarks

Evaluated with the exported `truesee_b0.onnx` (**EfficientNet-B0 "B0-mix"**, FP32, `16.03 MB`) running offline via `onnxruntime-react-native` with ML Kit face cropping (`16` sampled frames, `≥ 3` face frames required, calibrated thresholds `Real < 0.09`, `Uncertain 0.09–0.61`, `Fake > 0.61`):

| Benchmark | Result | Reference |
| :--- | :---: | :--- |
| **140k StyleGAN Test (2,000 images)** | **`1.000` ROC-AUC** | Baseline B0: `0.482` · B4: `0.465` ([`models/README.md`](./models/README.md)) |
| **FaceForensics++ C23 — All 6 Types (2,800 images)** | **`0.971` ROC-AUC** | Baseline B0: `0.623` · B4 (in-domain): `0.905` ([`models/README.md`](./models/README.md)) |
| **DFDC Unseen Clips — App Face-Skip Rule (371 scored clips)** | **`93.7%` decided accuracy · `0.861` AUC** | `2.7%` wrong · `57.4%` cautious Uncertain · `43.1%` fake caught as Fake ([`app_pipeline_dfdc.json`](./models/results/app_pipeline_dfdc.json)) |
| **PyTorch ↔ ONNX FP32 Parity (`n = 798`)** | **`100.0%` verdict agreement** | `AUC = 0.9905` · `max_abs_diff = 4.35e-6` ([`onnx_export.json`](./models/results/onnx_export.json)) |

> Model training and desktop inference scripts are in [`models/README.md`](./models/README.md); they are not needed to run the mobile app because the exported model ships in `TrueSeeFE/assets/models/`.

---

## Prerequisites

| Tool | Minimum version |
| --- | --- |
| Node.js | 22.13 (and below 23) |
| npm | 10 |
| Git | any recent version |
| Docker Desktop / Docker Engine with Compose v2 | any recent version |
| JDK | 17 |
| Android SDK (`ANDROID_HOME` set) | platform tools + an emulator image, or a physical phone |
| Android device or emulator | **Android 8.0 (API 26)** or newer |

iOS is not an acceptance target in Phase 1 (the build is configured but not verified).

## 1. Clone and configure

```powershell
git clone https://github.com/fino-2401ft/TrueSee.git
cd TrueSee
Copy-Item .env.example .env
Copy-Item TrueSeeBE/.env.example TrueSeeBE/.env
Copy-Item TrueSeeFE/.env.example TrueSeeFE/.env
```

(bash: use `cp` instead of `Copy-Item`.) Every variable is described in its `.env.example`.
`.env` files are git-ignored and must never be committed.

## 2. Start the database

```powershell
docker compose up -d
docker compose ps        # wait until the db service is "healthy"
```

This starts PostgreSQL 18 with a development database (`truesee`) and a test database
(`truesee_test`, created on first start).

**Port 5432 already in use?** (for example by a locally installed PostgreSQL) Set another port in
the root `.env` (`POSTGRES_PORT=5434`), use the same port in `TrueSeeBE/.env` (`DATABASE_URL=…:5434/truesee`
and `TEST_DATABASE_URL=…:5434/truesee_test`), then run `docker compose up -d` again.

**Sharing one database (Supabase):** set `DATABASE_URL` and `DB_POOL_MAX=6` in `TrueSeeBE/.env` as
shown in `.env.example`; Docker is then only needed for the integration tests. Keep
`TEST_DATABASE_URL` local, do not run `npm run prisma:seed` (it deletes and recreates the demo
data for everyone), and agree before applying a new migration. Realtime messages and call ringing
only reach devices connected to the same running backend.

## 3. Run the backend

```powershell
cd TrueSeeBE
npm ci
npm run prisma:migrate   # applies the migrations; safe to run repeatedly
npm run prisma:seed      # optional: demo users, posts and chats (password Demo1234)
npm run start:dev
```

Check it: `curl.exe -i http://localhost:3000/api/v1/health` → `200 {"status":"ok","database":"up"}`.
API docs (development only): <http://localhost:3000/api/docs>.

Demo accounts after seeding: `maya@truesee.demo`, `kenji@truesee.demo`, `elena@truesee.demo` and
others in `TrueSeeBE/prisma/seed.ts`. An account has one active session: signing in on a second
device signs out the first.

Optional avatar upload needs all three `CLOUDINARY_*` variables in `TrueSeeBE/.env`
(see `.env.example`). Leave them unset to run text-only profile edits; signature then returns
`UPLOAD_CONFIG_MISSING`.

The backend refuses to start if configuration is invalid (`CONFIG_INVALID`, naming the variable)
or if the database is unreachable for `DB_CONNECT_TIMEOUT_MS` (`DATABASE_UNREACHABLE`).
Rebuild the Expo dev client after adding `expo-image-picker` before testing gallery avatars.

**Voice/video calls (Phase 14)** need a LiveKit server. Create a project on
[LiveKit Cloud](https://cloud.livekit.io), copy its URL, API key and API secret into the three
`LIVEKIT_*` variables in `TrueSeeBE/.env`, and restart the backend. Without them everything else
works, but starting a call returns `CALLS_NOT_CONFIGURED`. To test a call you need two devices
signed in with two different accounts that share a direct chat. Expo Go is not supported.
Walkthrough: [`specs/007-voice-video-calls/quickstart.md`](./specs/007-voice-video-calls/quickstart.md); code overview: "Calls" in
[`ARCHITECTURE.md`](./ARCHITECTURE.md).

**Push notifications (Android)** use Firebase Cloud Messaging. Without this setup the app works, but
nothing arrives while it is closed, and calling someone whose app is closed returns
`CALL_PEER_UNAVAILABLE`.

1. In the [Firebase console](https://console.firebase.google.com) create a project and add an
   Android app with the package name `com.truesee.app`.
2. Download `google-services.json` into `TrueSeeFE/`, run `npx expo prebuild --platform android`
   there, and build the app again.
3. In Project settings → Service accounts, generate a private key. Put the JSON, or its base64 form,
   in `FIREBASE_SERVICE_ACCOUNT` (`TrueSeeBE/.env`, or the environment of the host) and restart the
   backend.

Both files are git-ignored. The private key is a secret: never commit or share it. Notifications
name the sender but never contain the message text. iOS is not supported (it needs APNs).

## 4. Run the mobile app (Android)

Set the backend address in `TrueSeeFE/.env`:

| Running on | `EXPO_PUBLIC_API_BASE_URL` |
| --- | --- |
| Android emulator | `http://10.0.2.2:3000/api/v1` (10.0.2.2 is your computer, seen from the emulator) |
| Physical phone on the same Wi-Fi | `http://<your-computer-LAN-IP>:3000/api/v1`, e.g. `http://192.168.1.20:3000/api/v1` |

For a physical phone, allow inbound TCP 3000 through the Windows firewall. The backend already
listens on all interfaces (`HOST=0.0.0.0`).

```powershell
cd TrueSeeFE
npm ci
npm run android          # builds the development build and installs it (first build takes a while)
```

**Phase 2 native modules** (`expo-router`, `expo-secure-store`, and peers) require a **dev-client
rebuild**. Prefer the short-path workspace used in Phase 1:

```powershell
cd C:\work\TrueSeeFE
npm ci
npx expo run:android -PreactNativeArchitectures=arm64-v8a
```

After changing `.env`, restart the bundler (`npm start`) so the new values are inlined.

**Deepfake check (Phase 15)** adds native modules (ONNX Runtime, ML Kit face detection, video
thumbnails, image manipulator), so an older dev client must be rebuilt. `npm ci` applies the
patches in `TrueSeeFE/patches/` automatically; `.npmrc` sets `legacy-peer-deps`
because the lockfile was written that way. To try it, copy a few short face clips to the
phone (for example DFDC sample videos, see [`models/README.md`](./models/README.md)) and tap
the centre button of the bottom bar.

## 4b. Register your first user

With the backend running (`TrueSeeBE/` → `npm run start:dev`):

- **Swagger** (development): open <http://localhost:3000/api/docs>, call `POST /api/v1/auth/register`
  with `{ "email": "you@example.com", "password": "Password1" }`, then `GET /api/v1/auth/me` with
  the returned access token as `Authorization: Bearer …`.
- **App**: open Register, create an account (password: at least 8 characters, one letter and one
  digit). You land on Home with no email-verification step. Login shows a `Server: …` status line.

### Auth environment variables (`TrueSeeBE`)

All optional; defaults match the product decisions. No signing secret is required (opaque tokens).

| Variable | Default | Range |
| --- | --- | --- |
| `AUTH_ACCESS_TTL_SECONDS` | `900` | 1–86400 |
| `AUTH_REFRESH_TTL_SECONDS` | `604800` (7 days) | 1–2592000 |
| `AUTH_LOGIN_MAX_FAILURES` | `5` | 1–100 |
| `AUTH_LOGIN_WINDOW_SECONDS` | `900` | 1–86400 |

## 5. Quality checks

Run inside `TrueSeeBE/` or `TrueSeeFE/`:

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | TypeScript strict type check |
| `npm run lint` | ESLint, zero warnings allowed |
| `npm run format:check` / `npm run format` | Check / apply Prettier formatting |
| `npm test` | Unit and component tests |
| `npm run test:integration` | Backend only: API tests against `truesee_test` (database must be running) |

The same checks run in GitHub Actions on every push to `main` and on pull requests
([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)).

## 6. Automated Android Release (Fastlane CI/CD)

Pushing a tag matching `milestone-*` or `v*` (or running the workflow manually via
**Actions → Release Android (Fastlane) → Run workflow**) executes
[`.github/workflows/release-android.yml`](./.github/workflows/release-android.yml):

1. Runs the mobile quality gate (`typecheck`, `lint`, `format:check`, `test`).
2. Runs `npx expo prebuild --platform android --no-install` — our Expo config plugin
   ([`TrueSeeFE/plugins/withReleaseSigning.ts`](./TrueSeeFE/plugins/withReleaseSigning.ts))
   injects `signingConfigs.release` reading `MYAPP_UPLOAD_*` Gradle properties while local dev
   builds safely fall back to `debug.keystore`.
3. Builds and signs `TrueSee_<tag>_Android.apk` (and optional `.aab`) via
   [`TrueSeeFE/fastlane/Fastfile`](./TrueSeeFE/fastlane/Fastfile).
4. Verifies the APK signature with `apksigner verify --verbose`, uploads workflow artifacts, and
   publishes the release directly to **GitHub Releases**.

Required **GitHub Repository Secrets** (`Settings → Secrets and variables → Actions`):

| Secret | Required | Purpose |
| --- | :---: | --- |
| `ANDROID_KEYSTORE_BASE64` | Yes | Base64-encoded contents of `truesee-release.keystore` |
| `ANDROID_KEYSTORE_PASSWORD` | Yes | Store password for the release keystore |
| `ANDROID_KEY_ALIAS` | Yes | Alias inside the release keystore |
| `ANDROID_KEY_PASSWORD` | Yes | Key password for that alias |
| `EXPO_PUBLIC_API_BASE_URL` | Recommended | Live backend URL ending in `/api/v1` (e.g. Render URL) |
| `GOOGLE_SERVICES_JSON_BASE64` | Optional | Base64-encoded `google-services.json` for FCM push notifications |

Trigger a release from the terminal:

```powershell
git tag -a milestone-3 -m "Milestone 3 Release"
git push origin milestone-3
```

## Team (50% – 50%)

**Vietnam–Korea University of Information and Communication Technology (VKU)** — Faculty of Computer Science

| Member | Student ID | Contribution |
| --- | :---: | :---: |
| **Vo Thanh Long** | `23IT147` | **50%** — Mobile, Backend, Offline Sync, On-Device Deepfake, CI/CD & Docs |
| **Nguyen Le Quoc Anh** | `23IT005` | **50%** — Mobile, Backend, Realtime/Calls, Push Notifications, Deepfake ML & Docs |

## Contributing

Commits follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`,
`test:`, `docs:`, `chore:`, `ci:`). Never force-push `main`.
