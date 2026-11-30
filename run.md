# TrueSee — Run Guide

Practical steps to run the full stack on Windows (backend + Android app + local Postgres).

## Prerequisites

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
cd C:\Projects\TrueSee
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

### Frontend API URL (`TrueSeeFE/.env`)

| Target | `EXPO_PUBLIC_API_BASE_URL` |
| --- | --- |
| Android emulator | `http://10.0.2.2:3000/api/v1` |
| Physical phone + USB (`adb reverse`) | `http://127.0.0.1:3000/api/v1` |
| Physical phone on Wi‑Fi | `http://<YOUR-LAN-IP>:3000/api/v1` |

After changing `.env`, restart the Metro bundler (`npm start`) so Expo picks up the new value.

### Windows: avoid “Filename longer than 260 characters”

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
Remove-Item -Recurse -Force C:\Projects\TrueSee\TrueSeeFE\android\app\.cxx -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force C:\Projects\TrueSee\TrueSeeFE\android\app\build -ErrorAction SilentlyContinue
```

## Daily run

Use **three** terminals (or keep DB in the background).

### 1. Database

```powershell
cd C:\Projects\TrueSee
docker compose up -d
docker compose ps
```

Wait until `db` is `healthy`. Default credentials (local only):

| | |
| --- | --- |
| Host | `localhost` |
| Port | `5434` (or `5432` if you did not override) |
| Database | `truesee` |
| User | `truesee` |
| Password | `truesee_dev_password` |

Stop later with `docker compose down` (data stays in the Docker volume).

### 2. Backend

```powershell
cd C:\Projects\TrueSee\TrueSeeBE
npm ci                  # first time / after lockfile changes
npm run prisma:migrate
npm run start:dev
```

Checks:

- Health: http://localhost:3000/api/v1/health → `{"status":"ok","database":"up"}`
- Swagger: http://localhost:3000/api/docs

### 3. Mobile app (Android)

**Physical phone over USB** (matches current `TrueSeeFE/.env` with `127.0.0.1`):

```powershell
adb devices
adb reverse tcp:3000 tcp:3000

cd C:\Projects\TrueSee\TrueSeeFE
npm ci                  # first time / after lockfile changes
npx expo run:android -PreactNativeArchitectures=arm64-v8a
```

Re-run `adb reverse tcp:3000 tcp:3000` after unplugging USB or rebooting the phone.

**Emulator** — set `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3000/api/v1`, then:

```powershell
cd C:\Projects\TrueSee\TrueSeeFE
npm run android
```

**Already installed app** — start Metro only:

```powershell
cd C:\Projects\TrueSee\TrueSeeFE
npm start
```

### Uninstall the app from the phone

```powershell
adb uninstall com.truesee.app
```

## Create a demo account

Seed demo users, posts and chats (password `Demo1234`), then sign in as `maya@truesee.demo` or
`kenji@truesee.demo`:

```powershell
cd C:\Projects\TrueSee\TrueSeeBE
npm run prisma:seed
```

Or, with the backend running, register your own account:

- **App:** Register screen (password ≥ 8 chars, at least one letter and one digit)
- **Swagger:** `POST /api/v1/auth/register` with body:

```json
{ "email": "demo@truesee.com", "password": "Password1" }
```

Then sign in with the same credentials.

## Browse the database (pgAdmin)

1. Ensure Docker DB is up (`docker compose ps`).
2. In pgAdmin: **Servers** → **Register** → **Server…**
3. Connection:

| Field | Value |
| --- | --- |
| Name | `TrueSee` |
| Host | `localhost` |
| Port | `5434` |
| Maintenance database | `truesee` |
| Username | `truesee` |
| Password | `truesee_dev_password` |

4. Open **Databases → truesee → Schemas → public → Tables**.

Or use Prisma Studio:

```powershell
cd C:\Projects\TrueSee\TrueSeeBE
npx prisma studio
```

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Cannot reach the server` on phone | Backend running? `adb reverse tcp:3000 tcp:3000`? Correct `EXPO_PUBLIC_API_BASE_URL`? Restart Metro after `.env` change. |
| `Filename longer than 260 characters` / ninja | Install CMake 3.31.6, set `android.cmakeVersion=3.31.6`, delete `android/app/.cxx` and rebuild. |
| Docker: cannot connect to pipe | Start **Docker Desktop**, then `docker compose up -d`. |
| pgAdmin: password authentication failed | Use exactly `truesee_dev_password` (not `truesee`). Clear saved password in server properties. |
| Health `database: down` | DB not healthy or `DATABASE_URL` port mismatch with `POSTGRES_PORT`. |
| Port 5432 conflict | Use `POSTGRES_PORT=5434` in root `.env` and matching URLs in `TrueSeeBE/.env`. |

## Quick checklist

```powershell
# Terminal A — DB
cd C:\Projects\TrueSee
docker compose up -d

# Terminal B — API
cd C:\Projects\TrueSee\TrueSeeBE
npm run start:dev

# Terminal C — phone bridge + app
adb reverse tcp:3000 tcp:3000
cd C:\Projects\TrueSee\TrueSeeFE
npm start
# first install / native rebuild:
# npx expo run:android -PreactNativeArchitectures=arm64-v8a
```
