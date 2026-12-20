# feature-commands-shadowmap

## Goal

Console feature commands:

- `/show caps` — list enabled features.
- `/enable <feature>` / `/disable <feature>` — toggle features.
- Features: **relief mapping** and **shadow mapping**.

## Shadow mapping design

- Directional sun: pitch 60°, bearing 225° (sun shining **from** SW);
  toward-sun vector ≈ (-0.354, +0.354, 0.866) in world axes
  (+x east, +y south, +z up). Shadows fall toward NE.
- Raytraced on the CPU against building boxes, but only from each vertex
  of each tile square (49×49 vertices over the 48×48 plot) — never
  per-pixel, never outside the plot.
- Traced **once per building change** (signature-cached in
  `WorldView.setBuildings`), uploaded as a 49×49 r32float texture
  (binding 6); the ground shader bilinearly samples it and multiplies
  colour by 0.5 in shadow when the shadows feature is on.

## Expected result

- `/show caps` lists every feature and its on/off state.
- `/enable relief mapping` / `/disable relief` toggles real relief
  (shader displacement gate + CPU building seating lift), live.
- `/enable shadow mapping` darkens ground NE of buildings by 50%;
  `/disable shadow mapping` removes it. Unknown features/names get a
  helpful reply listing valid ones.
- No WebGPU errors; `tsc --noEmit` clean; verified in-browser.

## Files

- `app/src/app/page.tsx` — command interception (caps/enable/disable).
- `app/src/components/city-view.tsx` — handle: getFeatures/setFeature.
- `app/src/render/world-view.ts` — feature state, shadow texture +
  binding 6, retrace-on-change, lift scaling.
- `app/src/render/shadow-map.ts` — CPU raytrace (new).
- `app/src/render/terrain-wgsl.ts` — relief gate in `surfaceZ`.
- `app/src/render/ground-clump.ts` — shadow sampling + 50% multiply.

## Verification

- `tsc --noEmit` clean in `syndinerd/app`.
- `/show caps` lists relief ON / shadow OFF initially; after
  `/enable shadow mapping` it lists shadow ON.
- Shadow on vs off (completed demo town, console folded): 1,152 pixels
  differ (max delta 107) in the buildings' NE neighbourhood — the 50%
  multiply; no shadow outside those areas.
- `/disable relief mapping` renders a perfectly flat plot with buildings
  seated on it; `/enable relief mapping` restores relief.
- `/enable bogus-weather` replies with the switchable-feature list.
- No WebGPU warnings (after fixing the 256-byte row alignment on the
  shadow texture upload).

## Follow-up: buildings in the shadowmap view (2026-12-13)

`/show shadowmap` keeps the building meshes visible (screen-space correct
against the terrain): each part instance carries a shadow factor sampled
from the traced grid at its centre (`applyInstanceShadows` → instance
v3.y), shaded greyscale-by-shadow with face shading kept in the debug
view, and multiplied by 50% in shadow in composite when shadow mapping is
enabled. Verified in-browser on the demo town (both sites visible with
their shadow streaks, no WebGPU warnings).

## Correction: per-pixel raytrace replaces the vertex grid (2026-12-13)

The 49x49 per-vertex traced grid read as detached blobs and made buildings
look like they floated. Shadow mapping is now a true per-pixel raytrace:
every fragment of the 48x48 plot (terrain and building meshes) ray-tests
the fixed sun direction against building boxes packed in a binding-7
uniform (`shadow-wgsl.ts`, `packShadowBoxes` in `shadow-map.ts`, rebuilt
on building change). The `/show shadowmap` view is black-based: light is
added only where the ray reaches the sun (shadowed stays black, lit is
bright; buildings keep face shading so forms read in screen space).
Verified in-browser: shadowmap view shows black base with lit plot and
building silhouettes; composite shadows on/off differ by 4,455 pixels
around the demo buildings (day-2 sites); no WebGPU warnings.

## Correction: roof self-shadowing (2026-12-13)

Roof slopes rendered black with only the ridge lit. Cause was not backface
culling: the occluder is the building's whole AABB, and slope points lie
inside that box (in the empty air above the slopes), so their shadow rays
immediately "hit" their own building. Fix: each packed box carries its
building id (`b1.w`) and `shadowAtPoint` skips the fragment's own box
(building shaders pass their `pick` id; terrain passes -1). Verified with
completed buildings: both slopes shade by face, terrain shadows attach
NE of each building in composite and in the shadowmap view.

## Correction: true ray-triangle tracing + /use shadow (2026-12-13)

Shadow rays now intersect actual geometry, ported from
LightAndGeometry/Raytracer: per-pixel primary hit from the (parallel,
orthographic) rasterizer, then a directional shadow ray (pitch 60deg,
bearing 225deg/from SW - a direction vector, not a point light) tested
with IntersectRayTriangleByEdges (Moeller-Trumbore) against the exact
template box/wedge triangles, broadphased per part by the bounding-sphere
quadratic (IntersectRaySphere). Terrain self-shadowing marches the
heightfield along the same ray. The shadowmap view is pure binary
(white = ray escapes, black = hit; outside the plot black).
`/use shadow` replaces standard shading entirely (base colour x binary
sun visibility); `/disable shadow` restores normal shading. Composite
with shadow mapping on multiplies colour by the shadowmap at 50%.
Terrain restored to the previous good state (FEATURE_SCALE 4,
RELIEF 16). WGSL gotcha found: swizzle assignment (lo.xy = ...) is
rejected by Tint - build vec3s from rotated components instead.
Verified in-browser across composite / use-shadow / shadowmap with
completed buildings; zero WebGPU warnings.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
