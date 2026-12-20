# local-login-url-entry

## Goal

Make the local (no `NEXT_PUBLIC_CONVEX_URL`) app show the login dialog and
support `?code=` and `/<player>` entry flows, matching the Convex experience.

## Current behaviour

- `SyndinerdApp` returned `<LocalGame/>` directly in local mode, skipping
  `LoginDialog`, `?code=` resolution and the `/<player>` slug entry.
- `LoginDialog` called Convex hooks unconditionally, so it could not render
  without a Convex provider.

## Expected result

- `/` always shows the login dialog (Convex or local variant).
- `?code=` in local mode resolves codes remembered in the browser and otherwise
  shows the login dialog prefilled with a clear error.
- `/<player>` creates a local town for the slug name with a random seed and
  passphrase, shows the pairing greeting, and exposes Player/Seed/Code in the
  navbar.
- Convex mode behaviour is unchanged.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
