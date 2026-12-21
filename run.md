# TrueSee — Run Guide

Practical steps to test the signed APK immediately or run the full stack locally on Windows (backend + Android app + local Postgres).

> All commands below assume you start from the repository root (`TrueSee/`). Replace `<repo-root>` with the folder where you cloned the repository.

## Option 0 — Quick Test (Signed Release APK, No Local Build Needed)

If you only want to review or demo the app connected to the live Render Cloud API (`https://truesee.onrender.com/api/v1`):

1. Download **`TrueSee_milestone-4_Android.apk`** from [GitHub Releases (`milestone-4`)](https://github.com/fino-2401ft/TrueSee/releases/latest) and install it on an Android 8.0+ (API 26+) device.
2. Verify the live backend is awake: `https://truesee.onrender.com/api/v1/health` → `{"status":"ok","database":"up"}` (Render free tier may take ~30–60 s on cold start).
3. Sign in with any thesis demo account (password **`Demo1234`**):
   - `newbie@truesee.demo` — `0` signals (`cold_start` feed mode)
   - `dev_fan@truesee.demo` — warm AI & Mobile user (`hybrid` mode, `α = 0.65`)
   - `maya@truesee.demo` — creator profile with 2-hop mutual follow connections

---

## Prerequisites (Local Development)

| Tool | Notes |
| --- | --- |
| Node.js | 22.13+ (below 23), npm 10 |
| Docker Desktop | Compose v2; must be running before `docker compose` |
| JDK 17 | Android builds |
| Android SDK | Platform tools (`adb`); set `ANDROID_HOME` |
| Android device or emulator | API 26+ |
| (Optional) pgAdmin 4 | Browse the database visually |

## One-time setup

```powershell
cd <repo-root>
Copy-Item .env.example .env
Copy-Item TrueSeeBE\.env.example TrueSeeBE\.env
Copy-Item TrueSeeFE\.env.example TrueSeeFE\.env
```

### If port 5432 is already in use

Edit root `.env`:

```env
POSTGRES_PORT=5434
```

Edit `TrueSeeBE/.env` so both URLs use the same port:

```env
DATABASE_URL=postgresql://truesee:truesee_dev_password@localhost:5434/truesee
TEST_DATABASE_URL=postgresql://truesee:truesee_dev_password@localhost:5434/truesee_test
```

### Optional Services (`TrueSeeBE/.env` & `TrueSeeFE/`)

The core social app, auth, posts, stories, recommendations, chat, and on-device deepfake check all work without external keys (except media upload / calls / push):

- **Cloudinary (avatar, post & chat media uploads):** set all three `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` in `TrueSeeBE/.env` (all-or-nothing).
- **LiveKit Cloud (1-1 voice/video calls):** set all three `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` in `TrueSeeBE/.env` (all-or-nothing; walkthrough in [`specs/007-voice-video-calls/quickstart.md`](./specs/007-voice-video-calls/quickstart.md)).
- **Android Push Notifications (FCM):** place `google-services.json` in `TrueSeeFE/` and set `FIREBASE_SERVICE_ACCOUNT` (JSON or base64) in `TrueSeeBE/.env`. Both are git-ignored.

### Frontend API URL (`TrueSeeFE/.env`)

| Target | `EXPO_PUBLIC_API_BASE_URL` |
| --- | --- |
| Live Render Cloud API | `https://truesee.onrender.com/api/v1` |
| Android emulator | `http://10.0.2.2:3000/api/v1` |
| Physical phone + USB (`adb reverse`) | `http://127.0.0.1:3000/api/v1` |
| Physical phone on Wi-Fi | `http://<YOUR-LAN-IP>:3000/api/v1` |

After changing `.env`, restart the Metro bundler (`npm start`) so Expo picks up the new value.

### Windows: avoid "Filename longer than 260 characters"

New Architecture CMake builds need long-path-capable Ninja (1.12+). Default SDK CMake 3.22.1 ships Ninja 1.10 and fails.

1. Enable Windows long paths (reboot if you just turned this on):

```powershell
# Run PowerShell as Administrator
New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name "LongPathsEnabled" -Value 1 -PropertyType DWORD -Force
```

2. Install CMake 3.31.6 (Android Studio → SDK Tools → Show Package Details → CMake, or):

```powershell
& "$env:ANDROID_HOME\cmdline-tools\latest\bin\sdkmanager.bat" "cmake;3.31.6"
# If ANDROID_HOME is unset, try: C:\Android\Sdk\cmdline-tools\latest\bin\sdkmanager.bat
```

3. Pin it in `%USERPROFILE%\.gradle\gradle.properties` (machine-local, not the repo):

```properties
android.cmakeVersion=3.31.6
```

4. Clear native caches before rebuilding:

```powershell
Remove-Item -Recurse -Force TrueSeeFE\android\app\.cxx -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force TrueSeeFE\android\app\build -ErrorAction SilentlyContinue
```

## Daily run

Use **three** terminals (or keep DB in the background).

### 1. Database

```powershell
cd <repo-root>
docker compose up -d
docker compose ps
```

Wait until `db` is `healthy`. Default credentials (local only, matching `.env.example`):

| Field | Value |
| --- | --- |
| Host | `localhost` |
| Port | `5432` (or `5434` if overridden above) |
| Database | `truesee` (test DB: `truesee_test`) |
| User | `truesee` |
| Password | `truesee_dev_password` |

Stop later with `docker compose down` (data stays in the Docker volume).

### 2. Backend

```powershell
cd TrueSeeBE
npm ci                  # first time / after lockfile changes
npm run prisma:migrate
npm run start:dev
```

Checks:

- Health: http://localhost:3000/api/v1/health → `{"status":"ok","database":"up"}`
- Swagger (development only): http://localhost:3000/api/docs

### 3. Mobile app (Android)

**Physical phone over USB** (set `EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:3000/api/v1`):

```powershell
adb devices
adb reverse tcp:3000 tcp:3000

cd TrueSeeFE
npm ci                  # first time / after lockfile changes
npx expo run:android -PreactNativeArchitectures=arm64-v8a
```

Re-run `adb reverse tcp:3000 tcp:3000` after unplugging USB or rebooting the phone.

**Emulator** — set `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3000/api/v1`, then:

```powershell
cd TrueSeeFE
npm run android
```

**Already installed app** — start Metro only:

```powershell
cd TrueSeeFE
npm start
```

### Uninstall the app from the phone

```powershell
adb uninstall com.truesee.app
```

## Seed demo data & accounts

Base demo users, posts, chats, and notifications (password `Demo1234`, e.g., `maya@truesee.demo`, `kenji@truesee.demo`):

```powershell
cd TrueSeeBE
npm run prisma:seed
```

Clustered **Adaptive Hybrid Recommendation** demo dataset (idempotent: `26` profiles across `4` topic clusters, `48` posts, comments, shares, and 2-hop follows — safe to re-run without deleting existing users):

```powershell
cd TrueSeeBE
npm run prisma:seed:demo
```

Recommended thesis demo accounts (password **`Demo1234`**):
- **`newbie@truesee.demo`** — `0` signals (`cold_start` fallback mode)
- **`dev_fan@truesee.demo`** — `20+` AI/Mobile signals (`hybrid` mode, `α = 0.65`)
- **`maya@truesee.demo`** — creator profile with 2-hop mutual follow bridges

To seed a remote **Render PostgreSQL** database safely without saving secrets in files:

```powershell
$env:DATABASE_URL="postgresql://...render.com/..."
npm --prefix "TrueSeeBE" run prisma:seed:demo
Remove-Item Env:DATABASE_URL
```

Or, with the backend running, register your own account:

- **App:** Register screen (password ≥ 8 chars, at least one letter and one digit)
- **Swagger:** `POST /api/v1/auth/register` with body:

```json
{ "email": "demo@truesee.com", "password": "Password1" }
```

Then sign in with the same credentials.

## Run Quality Checks & Automated Tests

```powershell
# Backend
cd TrueSeeBE
npm run typecheck
npm run lint
npm run format:check
npm test

# Backend integration tests (requires local Docker PostgreSQL with truesee_test)
npm run test:integration

# Mobile (from repository root)
cd ..\TrueSeeFE
npm run typecheck
npm run lint
npm run format:check
npm test
```

These same checks run automatically in GitHub Actions ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)).

## Browse the database (pgAdmin)

1. Ensure Docker DB is up (`docker compose ps`).
2. In pgAdmin: **Servers** → **Register** → **Server…**
3. Connection:

| Field | Value |
| --- | --- |
| Name | `TrueSee` |
| Host | `localhost` |
| Port | `5432` (or `5434` if overridden above) |
| Maintenance database | `truesee` |
| Username | `truesee` |
| Password | `truesee_dev_password` |

4. Open **Databases → truesee → Schemas → public → Tables**.

Or use Prisma Studio:

```powershell
cd TrueSeeBE
npx prisma studio
```

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Cannot reach the server` on phone | Backend running? `adb reverse tcp:3000 tcp:3000`? Correct `EXPO_PUBLIC_API_BASE_URL`? Restart Metro after `.env` change. |
| Render API slow on first request | Free-tier cold start can take 30–60 s; retry after opening `/api/v1/health`. |
| `Filename longer than 260 characters` / ninja | Install CMake 3.31.6, set `android.cmakeVersion=3.31.6`, delete `android/app/.cxx` and rebuild. |
| Docker: cannot connect to pipe | Start **Docker Desktop**, then `docker compose up -d`. |
| pgAdmin: password authentication failed | Use exactly `truesee_dev_password` (not `truesee`). Clear saved password in server properties. |
| Health `database: down` | DB not healthy or `DATABASE_URL` port mismatch with `POSTGRES_PORT`. |
| Port 5432 conflict | Use `POSTGRES_PORT=5434` in root `.env` and matching URLs in `TrueSeeBE/.env`. |

## Quick checklist

```powershell
# Terminal A — DB
cd <repo-root>
docker compose up -d

# Terminal B — API
cd TrueSeeBE
npm run start:dev

# Terminal C — phone bridge + app
adb reverse tcp:3000 tcp:3000
cd TrueSeeFE
npm start
# first install / native rebuild:
# npx expo run:android -PreactNativeArchitectures=arm64-v8a
```
