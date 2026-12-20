# park-mud-trees

## Goal

- Park footprint and front plaza should render as mud instead of concrete,
  like the market/farm/dock pads.
- Fix the park lawn pad z-fighting with the city overlay (both at z = 0.03).
- Add trees to the park (trunks + leafy canopies).

## Current behaviour

- `GroundClump.rebuildCity` mud set covers only market, farm and dock, so park
  tiles stay concrete.
- The park lawn pad is `zBase = 0`, `h = 0.03`; its top is exactly coplanar
  with the city overlay lift (`cityLift = 0.03`), causing z-fighting.
- Park has only a flat lawn pad and three low bushes; `materialForPart` maps
  every part with `h > 0.1` to `dark_green_grass`, so a trunk would get grass.

## Expected result

- Add `park` to the mud set in `GroundClump`.
- Raise the lawn pad top above the city overlay (e.g. `h = 0.07`) and seat
  bushes/trees slightly embedded on it.
- Add several stylised trees (small brown trunk box + green canopy box) and
  map brown park parts to `dark_timber`, green elevated parts to
  `dark_green_grass`, and the low lawn pad to `park_lawn`.
- Update the registry test that pinned the park as a flat patch with no
  height.

## Likely files

- `app/src/buildings/park.ts`
- `app/src/render/building-materials.ts`
- `app/src/render/clumps/ground-clump.ts`
- `app/tests/buildings-registry.test.ts`
