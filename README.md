# TrueSee — Offline-First Social Network, On-Device Deepfake Detection & Adaptive Hybrid Recommendations

[![TrueSee CI](https://github.com/fino-2401ft/TrueSee/actions/workflows/ci.yml/badge.svg)](https://github.com/fino-2401ft/TrueSee/actions/workflows/ci.yml)
[![Release Android (Fastlane)](https://github.com/fino-2401ft/TrueSee/actions/workflows/release-android.yml/badge.svg)](https://github.com/fino-2401ft/TrueSee/actions/workflows/release-android.yml)
[![GitHub Release](https://img.shields.io/github/v/tag/fino-2401ft/TrueSee?label=Release&color=0D7377&style=flat-square)](https://github.com/fino-2401ft/TrueSee/releases/latest)
[![Live Cloud API](https://img.shields.io/badge/Render_API-Live_HTTPS-46E3B7?style=flat-square&logo=render&logoColor=111827)](https://truesee.onrender.com/api/v1/health)

![React Native](https://img.shields.io/badge/React_Native-0.88-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![Expo SDK 58](https://img.shields.io/badge/Expo_SDK-58-1B1F23?style=flat-square&logo=expo&logoColor=white)
![NestJS 12](https://img.shields.io/badge/NestJS-12_(ESM)-E0234E?style=flat-square&logo=nestjs&logoColor=white)
![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL-18_(Prisma_7)-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-007ACC?style=flat-square&logo=typescript&logoColor=white)
![ONNX Runtime](https://img.shields.io/badge/ONNX_Runtime-B0--mix_16MB-005CED?style=flat-square)
![SQLite WAL](https://img.shields.io/badge/SQLite-WAL_Offline--First-003B57?style=flat-square&logo=sqlite&logoColor=white)
![LiveKit](https://img.shields.io/badge/LiveKit-WebRTC_Calls-000000?style=flat-square)
![Fastlane](https://img.shields.io/badge/Fastlane-Android_CI%2FCD-00F200?style=flat-square&logo=fastlane&logoColor=black)

**TrueSee** is a cross-platform mobile social networking and messaging application (**React Native 0.88 + Expo SDK 58 + NestJS 12 + PostgreSQL 18**) built around three engineering pillars: **privacy-preserving on-device deepfake awareness**, **Offline-First SQLite WAL synchronization**, and **real-time Adaptive Hybrid Filtering recommendations** — deployed continuously to **Render PaaS** with signed Android APKs published automatically via **Fastlane & GitHub Actions**.

> **Quick Links:** [Download Latest Signed APK (`milestone-4`)](https://github.com/fino-2401ft/TrueSee/releases/latest) · [Live Render Health Probe](https://truesee.onrender.com/api/v1/health) · [Adaptive Hybrid Recommendations](#adaptive-hybrid-filtering-recommendation-system) · [CI/CD & Cloud Pipeline](#6-automated-android-release-fastlane-cicd--cloud-deployment) · [Benchmark Results](#quantitative-on-device-deepfake-benchmarks) · [AI Collaboration Log](./docs/AI_COLLABORATION_LOG.md) · [Windows Run Guide](./run.md)

---

## App Screenshots (Real Android Devices)

| Sign In | Sign Up | Newsfeed & Stories | Create Post (Per-Post Privacy) |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/01_sign_in.png" width="175" alt="TrueSee Sign In" /> | <img src="docs/screenshots/02_sign_up.png" width="175" alt="TrueSee Sign Up" /> | <img src="docs/screenshots/03_newsfeed_stories.png" width="175" alt="TrueSee Newsfeed and Stories" /> | <img src="docs/screenshots/04_create_post.png" width="175" alt="TrueSee Create Post" /> |

| User Profile | Messenger Chats | Direct Chat | Notifications |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/05_profile.png" width="175" alt="TrueSee User Profile" /> | <img src="docs/screenshots/06_chats_list.png" width="175" alt="TrueSee Messenger Chats" /> | <img src="docs/screenshots/07_direct_chat.png" width="175" alt="TrueSee Direct Chat" /> | <img src="docs/screenshots/08_notifications.png" width="175" alt="TrueSee Notifications" /> |

| For You (Hybrid Feed) | People You May Know | Incoming Video Call | LiveKit 1-1 Video Call |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/09_for_you_hybrid.png" width="175" alt="TrueSee For You Hybrid Feed" /> | <img src="docs/screenshots/10_people_you_may_know.png" width="175" alt="TrueSee People You May Know" /> | <img src="docs/screenshots/11_incoming_video_call.jpg" width="175" alt="TrueSee Incoming Video Call" /> | <img src="docs/screenshots/12_live_video_call.jpg" width="175" alt="TrueSee LiveKit 1-1 Video Call" /> |

---

## Adaptive Hybrid Filtering Recommendation System

TrueSee computes personalized recommendations **in real time directly from PostgreSQL** inside `TrueSeeBE/src/recommendations/` (**zero offline training, zero schema migrations**), strictly enforcing per-post privacy inside SQL before any scoring runs:

<p align="center">
  <img src="docs/figures/truesee_hybrid_recommendation_diagram.png" width="100%" alt="TrueSee Adaptive Hybrid Filtering Pipeline & Weighting Curve" />
</p>

- **`For You` Feed (`GET /api/v1/recommendations/feed`)**:
  - Builds each viewer's live interest profile from follows, unique liked/commented/shared posts, authored posts, and profile metadata (`category`, `work`).
  - Filters up to `200` newest permitted posts directly in SQL (`authorId = viewerId`, `PUBLIC`, or `FOLLOWERS` from followed authors).
  - Blends **Content-Based** (`cosineSimilarity` + author/follow boosts), **48h Recency Decay**, **Log-Scaled Engagement** (`likes + 2·comments + 3·shares`), and **Neighbor-Based Collaborative Filtering** (`0.6·Jaccard(likes) + 0.4·Jaccard(follows)` across top active neighbors).
  - Uses an adaptive weight `α = min(0.65, signals / 20)`: brand-new accounts (`0` signals) run cleanly in **`cold_start`** mode (`100%` base score); accounts with `≥ 13` unique signals reach the **`0.65`** collaborative cap.
  - Mobile client (`PostsScreen.tsx`) includes sequence-guarded tab switching (`Latest ↔ For You`), deduplicated pagination, exact `isLikedByMe` lookup even on posts with `> 50` likes, and graceful offline fallback retaining the notice **`Showing latest feed while offline.`**
- **`People You May Know` (`GET /api/v1/recommendations/users`)**:
  - Excludes self and already-followed users, ranking candidates via **2-hop mutual follows (`45%`)**, **co-liked posts (`25%`)**, **profile overlap (`20%`: `category`, `location`, `work`)**, and **follower popularity (`10%`)** with 1-tap `Follow` / `Following` on the empty Search screen.
- **Realistic Clustered Demo Dataset (`npm run prisma:seed:demo`)**:
  - [`TrueSeeBE/prisma/seed-recommendations.ts`](./TrueSeeBE/prisma/seed-recommendations.ts) adds `26` rich, realistic profiles (`4` topic clusters: AI & Security, Photography & Travel, Mobile & DevOps, Coffee & Food), `48` posts (`42 PUBLIC`, `6 FOLLOWERS`, zero artificial engagement boosts), threaded comments, shares, and a 2-hop follow graph — safe and idempotent to re-run against Render PostgreSQL without deleting real user data.
  - Thesis demo accounts (password `Demo1234`): **`newbie@truesee.demo`** (`0` signals, `cold_start`), **`dev_fan@truesee.demo`** (`20+` signals, `α = 0.65` AI/Mobile hybrid), and **`maya@truesee.demo`** (creator + 2-hop bridges).

---

## Product & Engineering Traceability Matrix (SDD)

Built using **Spec-Driven Development (SDD)** (`specs/` + `.specify/`), covering **Roadmap Phases 1–15**, **Phase 1 Release CI/CD**, and **Phase 2 Hybrid Recommendations**:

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
| **Spec 009: Hybrid Recommendations** | [`specs/009-hybrid-recommendations/spec.md`](./specs/009-hybrid-recommendations/spec.md) | Adaptive real-time `For You` feed + `People You May Know` discovery + `seed-recommendations.ts`. |
| **Spec 010: Web Client** | [`specs/010-web-client/spec.md`](./specs/010-web-client/spec.md) | In progress: browser version from the same Expo code. |
| **AI Collaboration Log** | [`docs/AI_COLLABORATION_LOG.md`](./docs/AI_COLLABORATION_LOG.md) | Evidence-backed log of constraints, rejected AI code, defect fixes, and CI verification. |
| **Automated CI Pipeline** | [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) | Parallel `backend` (`postgres:18-alpine`, migrations ×2, unit + integration tests) & `mobile` jobs. |
| **Fastlane Release Pipeline** | [`.github/workflows/release-android.yml`](./.github/workflows/release-android.yml) | Signed APK/AAB build via Fastlane, `apksigner` verification, and GitHub Releases publishing. |

---

## Clean Architecture (Mobile — `TrueSeeFE`)

This repository holds two independent npm projects (`TrueSeeBE/` and `TrueSeeFE/`). The mobile app enforces a strict **inward-dependency Clean Architecture** across four layers, wired exclusively at the composition root (`TrueSeeFE/app/_layout.tsx`):

| Layer | Folder | Responsibility | Allowed Imports |
| --- | --- | --- | --- |
| **Domain** | `src/domain/` | Pure TypeScript entities, validation rules, deepfake thresholds (`Real < 0.09`, `Fake > 0.61`), recommendation types, sync retry policy | Nothing outside `domain` (**zero React / Expo / UI / SDK imports**) |
| **Application** | `src/application/` | Use cases (auth, posts, recommendations, stories, chat, calls, deepfake detection, unified `syncRunner`) + Zustand auth store | `domain` |
| **Infrastructure** | `src/infrastructure/` | REST APIs, Socket.IO client, `expo-sqlite` (WAL), `SecureStore`, Cloudinary signed uploads, ML Kit face cropper, ONNX Runtime, FCM bridge | `domain` |
| **Presentation** | `src/presentation/` + `src/theme/` | Screens, reusable UI, automatic Light/Dark design tokens (`useColors`, `useThemedStyles`) | `domain`, `application` types |

```text
TrueSee/
├── .github/workflows/
│   ├── ci.yml                     # Dual-job CI quality gate (backend + mobile)
│   └── release-android.yml        # Fastlane signed APK/AAB release & GitHub Releases
├── docker-compose.yml             # Local PostgreSQL 18 (truesee + truesee_test)
├── docs/
│   ├── AI_COLLABORATION_LOG.md    # Verified AI delegation, audits, fixes & CI evidence
│   ├── figures/                   # Architecture & CI/CD diagrams
│   └── screenshots/               # 12 real Android device screenshots
├── models/                        # Training, calibration, DFDC eval & ONNX export
├── TrueSeeBE/
│   ├── prisma/
│   │   ├── seed.ts                # Base demo seed (9 users, chat & notifications)
│   │   └── seed-recommendations.ts # Idempotent 26-user / 48-post clustered seed
│   └── src/                       # NestJS 12 (ESM): auth, users, follows, posts,
│                                  # recommendations, stories, conversations, messages,
│                                  # realtime, notifications, devices, calls, uploads, health
└── TrueSeeFE/
    ├── app/                       # Expo Router routes; _layout.tsx is the composition root
    ├── app.config.ts              # Dynamic Expo config + inline release signing plugin
    ├── assets/models/             # On-device EfficientNet-B0 ONNX model (truesee_b0.onnx)
    ├── fastlane/                  # Fastfile & Appfile (build_release_apk / build_release_aab)
    ├── modules/truesee-network/   # Local native Android module (IPv4 first, connect timeout)
    ├── modules/truesee-push/      # Local native Android module (FCM background calls/messages)
    └── src/
        ├── domain/                # Pure business types & rules (0 UI/SDK imports)
        ├── application/           # Use cases & offline sync orchestration
        ├── infrastructure/        # Network, SQLite WAL, SecureStore, ML Kit & ONNX adapters
        ├── presentation/          # React Native screens & components
        └── theme/                 # Automatic Light / Dark design tokens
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

iOS is configured for Expo builds but is not verified in the current release cycle.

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

**Port 5432 already in use?** Set another port in the root `.env` (`POSTGRES_PORT=5434`), use the
same port in `TrueSeeBE/.env` (`DATABASE_URL=…:5434/truesee` and `TEST_DATABASE_URL=…:5434/truesee_test`),
then run `docker compose up -d` again.

## 3. Run the backend

```powershell
cd TrueSeeBE
npm ci
npm run prisma:migrate     # applies migrations; safe to run repeatedly
npm run prisma:seed        # optional: base demo users, posts & chats (password Demo1234)
npm run prisma:seed:demo   # optional: idempotent 26-user / 48-post hybrid recommendation dataset
npm run start:dev
```

Check it: `curl.exe -i http://localhost:3000/api/v1/health` → `200 {"status":"ok","database":"up"}`.
API docs (development only): <http://localhost:3000/api/docs>.

Demo accounts after seeding (password `Demo1234`):
- **Hybrid Demo:** `newbie@truesee.demo` (`cold_start`), `dev_fan@truesee.demo` (warm AI/Mobile hybrid), `maya@truesee.demo` (creator + 2-hop mutuals).
- **Base Chat Demo:** `kenji@truesee.demo`, `elena@truesee.demo`, `alex@truesee.demo`, and others in `TrueSeeBE/prisma/seed.ts`.

To seed a remote **Render PostgreSQL** database safely without saving secrets in files:

```powershell
$env:DATABASE_URL="postgresql://...render.com/..."
npm --prefix "TrueSeeBE" run prisma:seed:demo
Remove-Item Env:DATABASE_URL
```

Optional features:
- **Cloudinary avatar & media uploads:** set all three `CLOUDINARY_*` variables in `TrueSeeBE/.env`.
- **Voice/video calls (LiveKit Cloud):** set the three `LIVEKIT_*` variables in `TrueSeeBE/.env` (walkthrough: [`specs/007-voice-video-calls/quickstart.md`](./specs/007-voice-video-calls/quickstart.md)).
- **Android push notifications (FCM):** place `google-services.json` in `TrueSeeFE/` and set `FIREBASE_SERVICE_ACCOUNT` in `TrueSeeBE/.env` (both are git-ignored).

## 4. Run the mobile app (Android)

Set the backend address in `TrueSeeFE/.env`:

| Running on | `EXPO_PUBLIC_API_BASE_URL` |
| --- | --- |
| Live Render Cloud API | `https://truesee.onrender.com/api/v1` |
| Android emulator | `http://10.0.2.2:3000/api/v1` |
| Physical phone on same Wi-Fi | `http://<your-computer-LAN-IP>:3000/api/v1` |

```powershell
cd TrueSeeFE
npm ci
npm run android          # builds and installs the development build
```

`npm ci` applies the native patches in `TrueSeeFE/patches/` automatically. After changing `.env`,
restart the bundler (`npm start`) so updated `EXPO_PUBLIC_*` values are inlined.

## 4b. Web version

The web app is built from the same code as the mobile app (`TrueSeeFE/`):

```powershell
cd TrueSeeFE
npm run web              # development server in the browser
npm run web:build        # static files in TrueSeeFE/dist
```

`npm run web` needs `WEB_ORIGINS=http://localhost:8081` in `TrueSeeBE/.env`, and calls the API on port
3000 of the same computer. To let the backend serve the built web app itself, set
`WEB_DIST_DIR=../TrueSeeFE/dist` and open `http://localhost:3000`. Use Edge, Chrome or Firefox for
local work: Safari refuses the sign-in cookie without HTTPS.

Signing in, the feed, posts, comments, stories, profiles, search, notifications and chat work, in step
with the phone. Posts, stories and messages written offline are sent later if the page stays open. The
deepfake check runs in the browser with the phone's model, and the clip is not uploaded. Voice and video
calls work between browsers and phones while the page is open; they need the `LIVEKIT_*` settings, and
HTTPS outside `localhost`. Progress: [`specs/010-web-client/tasks.md`](./specs/010-web-client/tasks.md).

**Browser tests.** With the backend on port 3000 serving the built web app, run
`npx playwright install` once and then `npm run test:e2e` in `TrueSeeFE/`. They cover sign-up, posts,
chat and the deepfake screen in Chromium, Firefox and WebKit (the engine of Safari). They create
accounts, so use a local database. `E2E_BACKEND_PORT` sets another port, and `E2E_CLIP=<file>` also
checks a real clip.

**Online: Vercel for the web app, Render for the API.** Live at <https://truesee.vercel.app> since
2026-12-22.
[`TrueSeeFE/vercel.json`](./TrueSeeFE/vercel.json) holds all web settings. Vercel passes `/api` on to
Render, so the sign-in cookie belongs to the web address. The chat socket goes straight to Render.

1. Tell the team, then deploy this backend on Render and run `npm run prisma:migrate`. Migration
   `20261222000000_session_client_type` only adds a column; phones stay signed in.
2. In Vercel, import the repository and set **Root Directory** to `TrueSeeFE`. Leave the other build
   settings as they are; no environment variables are needed.
3. On Render, set `WEB_ORIGINS=https://<your-app>.vercel.app` (no `/` at the end; separate several
   with commas). Without it chat and incoming calls do not work. Preview deployments have other
   addresses, so use the production address. Set `NODE_ENV=production` too, so the API docs at
   `/api/docs` are not public.
4. Publish a new APK: older ones keep ringing after a call is answered in the browser.

If the API moves, change its address in both places in `vercel.json`. The backend can also serve the web
app itself: build it and set `WEB_DIST_DIR=../TrueSeeFE/dist`.

## 5. Quality checks

Run inside `TrueSeeBE/` or `TrueSeeFE/`:

| Command | Purpose | Verified Status |
| --- | --- | :---: |
| `npm run typecheck` | TypeScript strict type check | PASS |
| `npm run lint` | ESLint, zero warnings allowed (`--max-warnings=0`) | PASS |
| `npm run format:check` / `npm run format` | Check / apply Prettier formatting | PASS |
| `npm test` | Unit & component tests (`TrueSeeFE`: `28/28` suites, `223` tests · `TrueSeeBE`: `11/11` suites, `96` tests) | **319 / 319 PASS** |
| `npm run test:integration` | Backend API + PostgreSQL 18 integration tests (`17/17` suites, `46` tests, incl. `recommendations.spec.ts`) | **46 / 46 PASS** |

The same checks run in GitHub Actions on every push to `main` and on pull requests
([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)).

### Local verification checklist

Before opening a pull request, run the checks for each project you changed:

```powershell
# Backend
cd TrueSeeBE
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test

# Integration tests (requires local PostgreSQL with truesee_test running)
npm run test:integration

# Mobile (from repository root)
cd ..\TrueSeeFE
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
```

## 6. Automated Android Release (Fastlane CI/CD) & Cloud Deployment

<p align="center">
  <img src="docs/figures/truesee_cicd_fastlane_pipeline.png" width="100%" alt="TrueSee Automated CI/CD, Fastlane Release & Cloud Pipeline" />
</p>

Pushing a tag matching `milestone-*` or `v*` (or running manually via **Actions → Release Android (Fastlane) → Run workflow**) executes [`.github/workflows/release-android.yml`](./.github/workflows/release-android.yml):

1. Installs dependencies (`npm ci`, applying native patches) and runs the mobile quality gate (`typecheck`, `lint`, `format:check`, `test`).
2. Sets up Ruby & Fastlane **after** the JS quality gate (so `vendor/bundle/` gems are never linted by ESLint).
3. Normalizes `EXPO_PUBLIC_API_BASE_URL` (trimming trailing `/` or `/health`), sets `EXPO_PUBLIC_APP_ENV=development` (matching `src/infrastructure/config.ts`), and runs `npx expo prebuild --platform android --no-install` — our inline config plugin inside [`TrueSeeFE/app.config.ts`](./TrueSeeFE/app.config.ts) (`injectReleaseSigning` / `withReleaseSigning`) injects `signingConfigs.release` reading `MYAPP_UPLOAD_*` Gradle properties while local builds fall back to `debug.keystore`.
4. Decodes the PKCS12 keystore from GitHub Secrets, builds and signs `TrueSee_<tag>_Android.apk` (and optional `.aab`) via [`TrueSeeFE/fastlane/Fastfile`](./TrueSeeFE/fastlane/Fastfile).
5. Verifies the APK signature with `apksigner verify --verbose`, uploads artifacts, publishes directly to **[GitHub Releases (`milestone-4`)](https://github.com/fino-2401ft/TrueSee/releases/latest)**, and deletes all temporary sensitive files (`if: always()`).

Backend continuous deployment runs on **Render PaaS** (`https://truesee.onrender.com/api/v1/health` → `{"status":"ok","database":"up"}`) with fail-fast Zod startup validation and PostgreSQL 18.

Required **GitHub Repository Secrets** (`Settings → Secrets and variables → Actions`):

| Secret | Required | Purpose |
| --- | :---: | --- |
| `ANDROID_KEYSTORE_BASE64` | Yes | Base64-encoded contents of `truesee-release.keystore` |
| `ANDROID_KEYSTORE_PASSWORD` | Yes | Store password for the release keystore |
| `ANDROID_KEY_ALIAS` | Yes | Alias inside the release keystore |
| `ANDROID_KEY_PASSWORD` | Yes | Key password for that alias |
| `EXPO_PUBLIC_API_BASE_URL` | Yes | Live backend URL ending in `/api/v1` (e.g. `https://truesee.onrender.com/api/v1`) |
| `GOOGLE_SERVICES_JSON_BASE64` | Yes | Base64-encoded `google-services.json`; without it the APK gets no notifications or calls while closed |

Trigger a new signed release from the terminal:

```powershell
git tag -a milestone-4 -m "Milestone 4 Release"
git push origin milestone-4
```

## Known Limitations & Verification Scope

Evidence tiers are separated honestly so reviewers can distinguish automated proofs from device-only or planned work:

- **Android (Verified):** Built, signed via Fastlane (`apksigner verify`), and tested on physical Android devices (`milestone-4` APK + 12 real screenshots in `docs/screenshots/`).
- **iOS (Static Only):** Cross-platform React Native + Expo configuration is present, but iOS builds and runtime are **not verified** in this release cycle (no macOS/Xcode runner available).
- **Deepfake Detection (`truesee_b0.onnx`):** On-device Small model weights (`16.03 MB`), Python evaluation JSONs (`models/results/`), and mobile unit tests (using a fake scorer in CI) are included; live offline device inference is demonstrated during defense. The optional **Server (Large)** fallback described in [`docs/deepfake-model-strategy.md`](./docs/deepfake-model-strategy.md) remains **planned** (not implemented in `TrueSeeBE/src/`).
- **Independent Verification:** GitHub Actions CI (`postgres:18-alpine` unit + integration tests and mobile Jest) and the live Render health endpoint (`https://truesee.onrender.com/api/v1/health`) are independently verifiable.

## Team (50% – 50%)

**Vietnam–Korea University of Information and Communication Technology (VKU)** — Faculty of Computer Science

| Member | Student ID | Contribution |
| --- | :---: | :---: |
| **Vo Thanh Long** | `23IT147` | **50%** — Mobile, Backend, Offline Sync, Hybrid Recommendations, On-Device Deepfake, CI/CD & Docs |
| **Nguyen Le Quoc Anh** | `23IT005` | **50%** — Mobile, Backend, Realtime/LiveKit Calls, Push Notifications, Deepfake ML & Render Cloud |

## Contributing

Commits follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`,
`test:`, `docs:`, `chore:`, `ci:`). Never force-push `main`.
