# mall-side-wall-zfight

## Goal

Stop the shopping mall's shorter hall side walls from z-fighting with the
flanking tower outer walls by insetting the hall slightly from the footprint
edges.

## Current behaviour

The wide hall spans `x = 0..7`, so its short (height 1.05) left/right side
walls are coplanar with the taller flanking towers' outer side walls at
`x = 0` and `x = 7`, causing z-fighting for the overlapping height.

## Expected result

Inset the hall horizontally (e.g. `x = 0.15`, `w = 6.7`) so its side walls sit
inside the towers instead of on the same plane; towers, atrium, roofs and
canopy keep their positions.

## Likely files

- `app/src/buildings/shopping-mall.ts`
