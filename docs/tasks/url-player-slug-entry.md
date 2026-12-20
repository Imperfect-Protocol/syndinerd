# URL player slug entry

## Goal

Open a new town directly from a player-name slug URL, skipping login.

## URL

`https://syndinerd.imperfectprotocol.ie/merry_shipmas`

- Segment `/<player>` is decoded, `_`/`-` become spaces, whitespace is collapsed,
  words are capitalised: `merry_shipmas` -> `Merry Shipmas`.
- Empty/invalid slug falls back to normal `/` behavior.

## Behaviour

- Convex mode (`NEXT_PUBLIC_CONVEX_URL` set): on load create a fresh game with a
  random seed and random passphrase (crypto-random, client-side). Derive the code
  with existing `makeCode(name, seed, passphrase)` and auto-enter via the existing
  backend `ensurePlayer` flow (passphrase never stored/shown). No login dialog.
- Persist to recent codes via `rememberCode` so the town is recoverable locally.
- Console shows a one-time greeting with the pairing instruction:
  `Tell @syndinerd on ASI:One: \`@syndinerd join <code>\`` (full code shown; not logged).
- `/` unchanged. `/?code=...` unchanged.
- Local mode (`NEXT_PUBLIC_CONVEX_URL` unset): no Convex code registry; fall back to
  normal local game (no slug auto-create). Documented safe/non-breaking choice.
- Guard with a ref to avoid re-creating on Fast Refresh/re-render; hard reload creates
  a fresh game (matches "launch new game").

## Files

- `app/src/app/[player]/page.tsx` — slug route.
- `app/src/app/page.tsx` — share game shell / support initial greeting.
- `app/src/lib/identity.ts` — reuse only.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
