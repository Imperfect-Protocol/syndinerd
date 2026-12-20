# URL code entry (skip login)

## Goal

Open a town directly from a shareable URL by passing the town code as a query
parameter, skipping the login dialog when the code resolves.

## URL

`https://syndinerd.imperfectprotocol.ie?code=0x7b784beb99357631`

The `code` query parameter is read client-side on load and normalized
(`trim().toLowerCase()`), matching the existing code format (`0x` + 16 hex).

## Behaviour

- Convex mode (`NEXT_PUBLIC_CONVEX_URL` set, default): on load, if `?code=` is
  present, resolve it with `convex.query(api.city.byCodeFull, { code })` (same
  source of truth as login). On success, enter the game with `{ code,
  playerName, seed }` and persist via `rememberCode`. While resolving, show a
  small loading state (no login-form flash).
- Unknown code: show the login dialog with the code prefilled and a clear error.
- Invalid/missing code: fall back to normal login. A bad supplied code shows the
  login dialog with the code prefilled and an error.
- Local mode (`NEXT_PUBLIC_CONVEX_URL` unset): there is no Convex resolver, so
  the param is ignored and the normal login dialog is shown (safe fallback;
  local mode has no server code registry to validate against). The code stays in
  the URL.
- The code is not logged; the URL keeps the param so the link is shareable. No
  redirect loop.

## Files

- `app/src/app/page.tsx` — read `?code=`, resolve/gate auto-entry vs login,
  loading state.
- `app/src/components/login-dialog.tsx` — optional `initialCode` / `initialError`
  props to prefill the bad/unknown-code fallback.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
