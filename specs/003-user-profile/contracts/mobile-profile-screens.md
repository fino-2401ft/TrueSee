# Mobile UI Contract: Profile (Roadmap Phase 3)

**Feature**: `specs/003-user-profile` | **Date**: 2026-11-29

English copy only. Composition lives in Expo Router `app/`; logic in `src/` layers
(Constitution II).

## Route tree (additions / changes)

```text
app/
  _layout.tsx                 # restore → Loading → gate
  index.tsx                   # → login | profile-complete | home
  (auth)/login.tsx
  (auth)/register.tsx
  (app)/_layout.tsx           # only reachable when profile complete
  (app)/home.tsx              # + links to Profile, Settings
  (app)/profile-complete.tsx  # blocking gate (+ Logout); outside (app) or guarded
  (app)/profile.tsx           # My Profile edit
  (app)/settings.tsx          # Account Settings (+ Logout)
```

Exact file grouping may place `profile-complete` outside `(app)` so the `(app)` layout never
mounts for incomplete users — implementer’s choice as long as the gate behavior holds.

## Layer boundaries

| Layer | Profile responsibilities |
| --- | --- |
| `domain` | Profile types; username/displayName/bio validators; error code → message maps; completeness predicate |
| `application` | Gate decision after `me`; `updateProfile`; `pickAndUploadAvatar` orchestration; signOut reuse |
| `infrastructure` | `usersApi`, `uploadsApi`, Cloudinary multipart upload, image picker wrapper |
| `presentation` | Screens + AvatarPicker control; no direct `fetch` / SecureStore |

## Screen: Profile Complete (blocking gate)

**Entry**: After register, login, or restore when `username` or `displayName` is missing.

**Shows**:
- Username, display name, bio fields
- Avatar picker control (thumbnail or placeholder) — **no URL text field**
- Save / Continue
- Logout (Phase 2 online rules)

**Does not show**: navigation to Home, Settings, or other authenticated destinations.

**Save**: Requires valid username + displayName. Avatar optional. On success → Home.

**Logout offline**: Stay on this screen; "You must be online to log out".

## Screen: My Profile

**Entry**: From Home (or Settings) when profile is complete.

**Shows**: Same editable fields + read-only id and createdAt; Save; optional Clear avatar.

**Avatar flow**:
1. Tap avatar / “Change photo” → system gallery (`expo-image-picker`).
2. Reject non-JPEG/PNG or > 5 MiB client-side with stable message.
3. Request signature → upload to Cloudinary → PATCH `avatarUrl`.
4. Show loading on avatar during upload; on failure keep previous image and show error from code.

## Screen: Account Settings

**Shows**: At least Logout. MAY show email (read-only). No password change in this phase.

**Logout**: Identical semantics to Phase 2 (online revoke first).

## Screen: Home (delta)

- Keep id + email status from Phase 2.
- Add navigation to My Profile and Account Settings.
- Logout on Home optional if Settings is reachable.

## Empty / loading / error

| State | Behavior |
| --- | --- |
| Gate loading (`me` in flight) | Loading screen ≤ 3 s pattern from Phase 2 |
| Incomplete after restore | Profile Complete, not Home |
| Validation errors | Inline field errors from codes (`USERNAME_TAKEN`, etc.) |
| Upload config missing | Message that avatar upload is unavailable; text profile still savable |
| Offline save | Network error; stay on form with values |

## Explicitly not in Phase 3 UI

- Other-user profile with follow
- Follower counts / lists
- User search
- Posts / feed
- Camera capture (gallery only)
- Avatar URL text input
