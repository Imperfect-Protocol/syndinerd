# remove-local-login

## Goal

Remove the local-mode login variant: the app runs on Convex; without Convex it
skips the login screen and opens the local game directly.

## Expected result

- `LoginDialog` is Convex-only (queries Convex for player/seed resolution).
- `SyndinerdApp` renders `LoginDialog` / `?code=` resolution only in Convex
  mode; without `NEXT_PUBLIC_CONVEX_URL` it renders `LocalGame` directly.
- `/<player>` creates a Convex slug town only in Convex mode; otherwise falls
  back to the normal local game.
- `useLocalBackend` takes no identity entry.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
