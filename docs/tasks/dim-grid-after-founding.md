# dim-grid-after-founding

## Goal

Once the town is founded, render the claim grid at 50% of its current
brightness; before founding it keeps the current full brightness.

## Current behaviour

`gridFs` draws claim grid hairlines with fixed alpha (`0.45` with color grid,
`0.17` plain green). It stays at the same brightness before and after founding.

## Expected result

- Unfounded: grid brightness unchanged.
- Founded (`cityOrigin !== null`): grid lines rendered at 50% visual intensity
  (alpha halved), in both color-grid and plain-green modes.
- The fade rides the existing material uniform `extra.y` (no new pipeline
  variants).

## Likely files

- `app/src/render/materials.ts`
- `app/src/render/clumps/ground-shader.ts`
- `app/src/render/world-view.ts`
