# hide-lightmap-until-founded

## Goal

Do not bake or render the light map while the 48×48 town plot is still
unclaimed (before the first building is placed). The light map should only
appear once founding confirms the actual city origin.

## Current behaviour

`WorldView.requestLightMapBake()` falls back to `terrainOrigin` when
`cityOrigin` is null, so an unfounded world bakes a light map at the terrain
window origin (typically `0,0`). Because the claim grid follows the camera
while unfounded, the baked light map stays stuck at `0,0` instead of matching
the selected plot. The light/radiosity render passes also run unconditionally,
sampling the dummy/zero light-map texture when no real bake has happened.

## Expected result

- While `cityOrigin` is null (unfounded), `WorldView` does not request or bake
  a light map, clears any existing maps, and skips the light/radiosity draw
  passes (haze still draws).
- When the first building is placed and the city is founded, `cityOrigin` is
  set from the confirmed terrain origin, the light map bakes at that origin,
  and the light/radiosity passes resume.
- `/show lightmap` and `/show radiosity` continue to work once founded.

## Likely files

- `app/src/render/world-view.ts`
- `app/src/render/lightmap/lightmap-controller.ts`
