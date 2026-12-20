# heightmap-cuts

## Goal

Buildings cut the terrain to fit: inside building footprints and their front
plazas, `height = min(noise, buildingBase)` where `buildingBase` is the LOWEST
terrain height across the footprint. Roads never cut; they drape on the
surface.

## Current behaviour

- `terrain.ts` already has `FlatPatch { x, y, w, d, z }` (global tile coords),
  `TerrainField.flats`, and `heightAt` clamping via `min(noise, patch.z)`.
- `terrain-wgsl.ts` already reads binding 5 (`array<vec4<f32>, 65>` uniform).
- `god.ts` has plaza/road/Dijkstra support and `state.flats` / `state.plazas`.
- `world-view.ts` declares `flatsUniform` / `flats` class fields but never
  assigns them → TS2564, and the bind group lacks binding 5 → all pipelines
  rejected → black screen.

## Expected result

- Compile clean, app renders on http://localhost:3100.
- Buildings sit flat at the lowest footprint height; concrete under footprint
  and a 1-tile-deep front plaza of exactly the front width; roads run in a
  2-deep strip beyond the plaza and never cross buildings or plazas.

## Files

- `src/render/world-view.ts` (uniform buffer, bind group, `setFlats`)
- `src/components/city-view.tsx`, `src/app/page.tsx` (prop plumbing)
- `src/lib/economy/god.ts` (placement rules per handover Fix 3)

## Result (2026-12-12)

- `world-view.ts`: `flatsUniform` created (1040 bytes), binding 5 added to
  group0 layout + bind group, passed through the constructor; `setFlats`
  uploads up to 32 patches and seats buildings via `field.flats`.
- `city-view.tsx` / `page.tsx`: `flats` prop plumbed; applied at create and
  on every snapshot change (effect before the buildings effect).
- `god.ts`: `frontPlazaTiles` helper (1 tile deep, exact front width);
  `layPlaza` cuts footprint + plaza at the LOWEST footprint height (two
  global FlatPatches, heights clamped, concrete paved, plaza tiles
  recorded); `layRoad` strip is now 2 deep beyond the plaza at exact front
  width and `canRoad`/`enterCost` reject plaza tiles; `findSpot` validates
  footprint AND plaza tiles (in bounds, dry, unoccupied, off plazas, never
  on roads), water adjacency spans footprint + plaza; boats unchanged.
- Bonus fix: WGSL `flatClamp` assigned to its parameter (illegal in WGSL);
  now uses a local `var h`.
- Verified: `tsc --noEmit` clean, `next build` clean, headless WebGPU
  screenshot renders city + plazas with no WGSL errors, and a 30-seed
  invariant test (no overlaps, no roads on plazas/buildings, flats = 2 per
  non-boat building) passes.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
