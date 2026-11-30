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

> **Quick Links:** [Download Latest Signed APK (`milestone-4`)](https://github.com/fino-2401ft/TrueSee/releases/latest) · [Live Render Health Probe](https://truesee.onrender.com/api/v1/health) · [Adaptive Hybrid Recommendations](#adaptive-hybrid-filtering-recommendation-system) · [CI/CD & Cloud Pipeline](#6-automated-android-release-fastlane-cicd--cloud-deployment) · [Benchmark Results](#quantitative-on-device-deepfake-benchmarks)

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
