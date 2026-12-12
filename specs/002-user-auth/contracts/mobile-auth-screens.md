# Contract: Mobile Auth Screens (Roadmap Phase 2)

**Feature**: `specs/002-user-auth` | Replaces the Phase 1 `mobile-app-shell.md` screen. The
backend-status line is reused (research R16).

## Routes (Expo Router, `TrueSeeFE/app/`)

| Route | File | Shown when | Screen (`src/presentation/`) |
| --- | --- | --- | --- |
| (root layout) | `app/_layout.tsx` | Always | Restores the session; renders `LoadingScreen` instead of the route stack while `status === 'restoring'` |
| `/` | `app/index.tsx` | — | Redirects to `/home` if `signedIn`, else to `/login` |
| `/login` | `app/(auth)/login.tsx` | `signedOut` | `LoginScreen` |
| `/register` | `app/(auth)/register.tsx` | `signedOut` | `RegisterScreen` |
| `/home` | `app/(app)/home.tsx` | `signedIn` | `HomeScreen` |

Guards:

- The `(app)` group layout redirects to `/login` when the status is not `signedIn`.
- The `(auth)` group layout redirects to `/home` when the status is `signedIn`.
- Back navigation from Home never returns to Login or Register; redirects replace the history
entry instead of pushing a new one.

## Splash / init (US4)

- The system splash hides automatically. While the app reads `truesee.auth.session` from
  SecureStore, `LoadingScreen` is shown (testID `loading-screen`: the "TrueSee" name and an
  `ActivityIndicator`). Neither Login nor Home renders during this time (research R19). The read
  is time-boxed to 3 seconds; on timeout the app treats it as no session.
- **No session, or a session that cannot be parsed**: go to `/login` (US4-1).
- **Stored session**: set `signedIn` with the cached user, go to `/home`, then call `GET /auth/me`
  in the background. What happens next depends on the result:
  - **200**: update the user; no note is shown (US4-2).
  - **401**: one refresh is tried (research R15). If the server rejects the refresh, local data
    is cleared and the app goes to `/login` (US4-3).
  - **Network failure or 10-second timeout** (on `me` or on the refresh): stay on `/home` with
    the cached user and show the offline note (see HomeScreen). The user is **not** signed out
    (US4-4).

## LoginScreen (`/login`)

| Element | testID | Behaviour |
| --- | --- | --- |
| Email input | `login-email` | `keyboardType="email-address"`, `autoCapitalize="none"`, `autoComplete="email"` |
| Password input | `login-password` | `secureTextEntry` |
| Sign in button | `login-submit` | Disabled while a request is pending or either field is empty (prevents double-tap) |
| Error text | `login-error` | Shown from the code map below; cleared on edit |
| "Create an account" link | `login-to-register` | Navigates to `/register` |
| Backend status line | `backend-status` | "Server: connected", "Server: unreachable" or "Server: unhealthy" (Phase 1 health check) |

On success, the app saves the session to SecureStore **before** setting `signedIn`, then replaces
the route with `/home` (US2-1).

## RegisterScreen (`/register`)

| Element | testID | Behaviour |
| --- | --- | --- |
| Email input | `register-email` | As on Login |
| Password input | `register-password` | `secureTextEntry`; the hint below the field states the policy |
| Password hint | `register-password-hint` | "At least 8 characters, with a letter and a number." |
| Create account button | `register-submit` | Disabled while pending; local validation runs first (same rules as the server) |
| Error text | `register-error` | From the code map |
| "I already have an account" link | `register-to-login` | Navigates to `/login` |

On success there is no verify-email step: the app saves the session, sets `signedIn` and replaces
the route with `/home` (US1-1, FR-013a).

## HomeScreen (`/home`)

| Element | testID | Behaviour |
| --- | --- | --- |
| User id | `home-user-id` | From the store |
| Email | `home-user-email` | From the store |
| Offline note | `home-offline-notice` | "Offline — can't reach server". Shown only after the last `me` check failed on the network |
| Retry button | `home-retry` | Inside the offline note. Repeats the `me` check: 200 hides the note; a server rejection goes to `/login`; a network failure keeps the note |
| Logout button | `home-logout` | Disabled while pending |
| Logout error text | `home-logout-error` | Shown when logout fails; cleared on the next attempt |

Logout (US3, research R4). Call `POST /auth/logout` through `authorizedFetch` with a 10-second
timeout, then act on the result:

| Result | Action |
| --- | --- |
| 204 | Delete `truesee.auth.session`, reset the store to `signedOut` with no user, and replace the route with `/login` |
| 401 after the one refresh attempt is rejected | Same as 204, because the session is already dead on the server |
| Network failure or timeout | Keep the stored session and the store unchanged, stay on Home, and set `home-logout-error` to "You must be online to log out." (US3-6) |
| Any other error (5xx) | Keep the session; `home-logout-error` = "Something went wrong. Please try again." |

After a successful logout, the Login fields start empty; no previous email is pre-filled
(FR-011).

## Error code to message map (client branches on `code` only)

| Code | Message shown |
| --- | --- |
| `EMAIL_INVALID` | "Enter a valid email address." |
| `PASSWORD_POLICY_VIOLATION` | "Password must be at least 8 characters and include a letter and a number." |
| `EMAIL_ALREADY_REGISTERED` | "An account with this email already exists." |
| `INVALID_CREDENTIALS` | "Email or password is incorrect." |
| `TOO_MANY_SIGN_IN_ATTEMPTS` | "Too many attempts. Try again in N minutes." (N = `Retry-After` / 60, rounded up) |
| `VALIDATION_FAILED` | "Please check the form and try again." |
| Network error or timeout on register or login | "Cannot reach the server. Check your connection and try again." |
| Network error or timeout on logout | "You must be online to log out." |
| Any other code or 5xx | "Something went wrong. Please try again." |

No partial authenticated state is kept after any failure (network edge case).

## Layer boundaries

- **domain**: `AuthUser`, `AuthSession`, `AuthErrorCode`, `validateEmail`, `validatePassword`,
and the message map. Pure, with no imports from React, Expo or fetch.
- **application**: the use cases `register`, `signIn`, `signOut`, `restoreSession` and
`loadCurrentUser`, plus the Zustand vanilla store. These depend on `AuthApi` and `SessionStore`
ports only.
- **infrastructure**: `authApi` (fetch, 10-second timeout), `authorizedFetch` (single-flight
refresh) and `secureSessionStore` (`expo-secure-store`).
- **presentation**: the screens (including `LoadingScreen`) and the `useAuthStore` hook. Route files in `app/` only compose
the dependencies.
