# ground-shader-black-screen-fix

## Goal
Restore rendering after the smooth-terrain / surrounding-big-tiles refactor
left the screen entirely black (navbar and chat only).

## Root cause
`src/render/ground-clump.ts` fragment shader called
`terrainColour(in.world, h, frame.camPos.x)` — three arguments — while the
function is declared as `terrainColour(p : vec2<f32>, h : f32)` (two). The
WGSL module failed to parse ("too many arguments in call to 'terrainColour',
expected 2, got 3"), which invalidated the ground, city and grid render
pipelines; every command buffer that referenced them was rejected, so even
the sky drew nothing.

## Fix
Drop the unused third argument at the call site:
`terrainColour(in.world, h)`. (If animated water colour is wanted later,
add a `time : f32` parameter to `terrainColour` itself and use it.)

## Result
tsc clean, build clean, server on :3100. Verified by headless screenshot:
smooth heightmapped terrain renders with the bright 48×48 claim and grid,
dimmed surrounding field, and the demo city's buildings.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
