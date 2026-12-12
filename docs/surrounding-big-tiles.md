# surrounding-big-tiles

## Goal

Render the eight big world tiles surrounding the playable one, so the world
does not float in an empty background. Surrounding big tiles: **no green
grid**, colour **multiplied by 0.5**.

A "big tile" is one 48×48 chunk of small tiles (`WORLD_SIZE` × `WORLD_SIZE`).
The playable world is the centre big tile; the eight around it form a 3×3
field.

## Current behaviour

- `src/lib/world/terrain.ts` generates a single 48×48 `Terrain` and the god
  owns it. The island generator sinks its own borders into water and pushes
  the eastern strip below sea level.
- `src/render/tile-clump.ts` uploads exactly 48×48 instances, draws the flat
  tile colour for all of them, then draws the additively blended green grid
  over the same range.
- `src/render/world-view.ts` passes the centre `Terrain` to `TileClump` and
  updates it when the god changes tiles (concrete plazas).
- Beyond ±24 world units there is nothing but the sky clear colour.

## Expected result

- The renderer draws a 3×3 field of 48×48 big tiles (20,736 small tiles).
- The centre big tile keeps the current terrain character, the green grid,
  full brightness, and all gameplay updates.
- The eight surrounding big tiles show continuing terrain, **without the
  grid**, at **50% brightness** (tile colour × 0.5).
- Panning and zooming out reveals the surroundings; at default zoom they fill
  the margins behind the city.

## Design

The terrain is **one continuous field sampled over global tile coordinates**,
in the same spirit as SkyNERD's single `heightAt`: unchanged by which big
tile a point falls in. There are no per-chunk islands and no chunk-edge
borders. The playable centre big tile is an island *within* that field — its
east coast and coastal frame are smooth height features that start inside
the playable tile and fade back into the open field across the neighbouring
chunks. The water and land therefore run straight through the ±24 big-tile
boundaries, and the seams cannot show.

The terrain generator builds the whole 3×3 field (`generateWorldField`) from
one noise field at the same frequency per small tile, then `generateTerrain`
extracts the centre chunk for the economy exactly as before. The playable
island keeps its water frame and east coast; the surrounding land and sea
simply continue outside it.

Rendering darkens everything outside the centre big tile. The check is the
fragment's world position against the centre half-size (24 units), so no
per-instance flag is needed. Grid instances are ordered centre-first so the
grid pipeline can draw only the first 48×48 instances.

## Files

- `app/src/lib/world/terrain.ts` — `seed` on `Terrain`, `generateWorldField`,
  centre-chunk extraction in `generateTerrain`; island coast/frame as smooth
  field features that continue past the big-tile edge.
- `app/src/lib/world/rng.ts` — `tileNoise2D`, unbounded lattice noise on world
  tile coordinates.
- `app/src/render/tile-clump.ts` — 3×3 instance buffer, centre-first order,
  grid limited to the centre range, 50% darkening in the tile shader.
- `app/src/render/world-view.ts` — generate the field from `terrain.seed` and
  hand it to `TileClump`; gameplay tile updates still address the centre.

## Constraints

- The economy (`God`, `isWater`, `isBuildable`, concrete plazas) still sees a
  48×48 `Terrain`; no gameplay coordinates change.
- The existing grid appearance on the playable tile is unchanged.
- No npm commands without approval; verify with `tsc --noEmit` and the running
  dev server.
