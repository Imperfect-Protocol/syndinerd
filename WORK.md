# WORK

## multi-tile-rotated-templates

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-12
- **Details:** [docs/multi-tile-rotated-templates.md](docs/multi-tile-rotated-templates.md)

One canonical template per building kind (house 3×2, town hall 7×3, church 5×5, market 9×9, yard 2×2, dock/fishboat 1×1), rotated 90/180/270° on the GPU via `rot2()` quarter-turns in the vertex shader. Gable-roof wedge primitive added. Economy claims every tile of the rotated footprint and stores the facing.

## surrounding-big-tiles

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-12
- **Status:** In progress
- **Details:** [docs/surrounding-big-tiles.md](docs/surrounding-big-tiles.md)



## ground-shader-black-screen-fix

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-12
- **Details:** [docs/ground-shader-black-screen-fix.md](docs/ground-shader-black-screen-fix.md)

Black screen after the smooth-terrain refactor: the ground shader called `terrainColour` with 3 arguments while it takes 2, so the WGSL module failed to parse and every pipeline/command buffer was invalid. Dropped the unused argument; world renders again.
