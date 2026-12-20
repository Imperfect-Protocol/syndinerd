# Agent builds where you look (camera-aware founding)

## Goal

When the player scrolls the map somewhere and asks the Fetch.ai agent to
build, the town (and its 48×48 claim) must appear **where the player is
looking** — not pinned at world origin (0,0).

## Current behaviour

- Pre-founding, the bright 48×48 claim window follows the camera
  (client-side only). The camera exists nowhere on the server.
- The click path founders correctly: the client passes its current window
  origin into `God.foundCity(originI, originJ, i, j, pending)`.
- The agent's coordinate-founding path (`build town hall at x y` →
  `God.foundAtCoords`) hardcodes `originI = 0; originJ = 0`, so every
  agent-founded town pins at the world origin regardless of the player's
  view. (Documented as a known limitation in
  `shipmas-starter/fetch-agent/docs/tasks/no-autoplace-use-maps.md`.)
- `/agent/maps` for an unfounded town describes the STORED default window
  (`originI/originJ` = −24/−24), not the player's view.

## Expected result

1. **The client reports its camera** — the window origin (`cameraI`,
   `cameraJ`) persists to Convex, throttled on pan (e.g. a `city.setCamera`
   mutation on the city record, or piggybacked on an existing sync). No
   passphrase/secret involved.
2. **The agent can see it**: `GET /agent/identity` (and `/agent/maps`)
   report the camera window for unfounded towns; founded towns keep their
   locked claim window.
3. **The founding honours it**: the agent's coordinate founding resolves
   against the STORED camera window — `foundAtCoords` founders at
   `(cameraI, cameraJ)` exactly like the click path, so the claim pins
   where the player was looking.
4. **The agent needs no change**: it already reads `originI/originJ` from
   the maps and picks local 1-based coords; once the maps describe the
   camera window, its founding picks are valid there automatically.

## Constraints

- Server-authoritative: the camera is a hint the player's own client
  reports; the God re-validates everything as always.
- Keep one source of truth for the founding window: the maps the picker
  validated against and the founding mutation must agree on originI/originJ.
- No new HTTP endpoints required if `/agent/identity` carries the camera.
- Throttle the client's camera writes (pan happens at 60fps).

## Files (likely)

- `app/src/components/city-view.tsx` / `src/lib/world/world-view` — report
  the window origin on pan.
- `app/convex/schema.ts` + `app/convex/city.ts` — persist `cameraI/cameraJ`.
- `app/convex/http.ts` — surface the camera in `/agent/identity` (+ maps
  for unfounded towns).
- `app/src/lib/economy/god.ts` — `foundAtCoords` honours the stored camera
  origin (the click path already does).

## Verification

- Scroll the browser to a coast, then ask the agent to `build town hall`:
  the town founds in view; the maps' `originI/originJ` equals the camera
  origin pre-founding; `/agent/identity` reports it.
- The click-founding path is unchanged; typecheck clean.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
