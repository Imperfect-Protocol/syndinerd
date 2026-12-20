# agent-bridge-autoplacement

## Goal

Continue toward the handover milestone: connect the Fetch.ai agent to the
same deterministic `god.ts` economy. The new point-to-place flow broke the
bridge's assumption that builds are immediate — an agent cannot click the
map, so `build a house` would pend forever.

## Result

- `God.autoPlacePending()`: resolves a waiting placement deterministically
  (founding via findSpot at the water; any building via findSpot + the full
  `spotInvalid` validator + facing/road rules), exactly like a click would.
  Returns null when nothing pends.
- `/api/god/agent`: after `handle()`, any pending placement is
  auto-resolved; the reply reflects the auto-placement. Population in the
  snapshot now comes from `snap.population` (was the old 4-per-house
  formula).
- Verified offline (tsx: founding, house, people-rule refusals, no-op when
  nothing pends) and live on the prod server: `build town hall at 5,5`
  founds at the NE-corner-anchored spot; `build a house` auto-places
  without a click; `status` reports people; `GET /api/god/state` exposes
  snapshot + terrain.

## Next (Phase 2, needs the person's decision)

- Deploy (target TBD — Wasmer Edge / Vercel; set AGENT_TOKEN and
  SYNDINERD_STATE_PATH), then point the Fetch.ai agent at the bridge.
- Longer term: move the player's chat onto the same server-side God so
  player and agent share one city.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
