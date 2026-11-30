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

