# Graphics pipeline variants, staged passes and deterministic textures

Compile-time rendering variants replace every runtime graphics on/off
flag in Syndinerd's WGSL. Toggling a setting selects a shader/pipeline
variant or skips a pass; it never re-rasterizes material textures.

## Compile-time configuration

- `app/src/render/render-config.ts` — `RenderConfig` (`lightmap`,
  `radiosity`, `textures`, `haze`, `relief`, `glare`, `colorGrid`,
  `smoothGrid`, effective `kernelSize` 1/3/5, effective
  `resolutionDivisor` 1/2/4) plus `materialShaderConfig` /
  `groundShaderConfig` adapters and `sameConfig`.
- `imperfect-graphics/src/textures/material-wgsl.ts` — `wgslMaterial(config)`
  emits only the bindings/functions for the enabled stages (no
  `frame.features` reads or runtime flag branches). Convolution kernels
  for 1×1 / 3×3 / 5×5 are unrolled at generation time and emit only
  non-zero taps. `WGSL_MATERIAL` remains the all-on 5×5 default.
- `app/src/render/terrain-wgsl.ts` — `terrainWgsl(relief)` compiles the
  relief vertex law or a flat plane; no runtime relief flag.
- `app/src/render/materials.ts` — `MaterialResources` keeps the 30
  deterministic SVG-authored PBR maps (48×48 albedo/normal/roughness)
  rasterized once at page load into texture arrays. Its uniform carries
  dynamic values only (plot, light gain/ambient, map sizes, visibility,
  haze start); there is no flags field.

## Staged passes

The frame is now assembled as explicit render stages:

1. Base geometry (`groundFs`, `cityBaseFs`, `boxBaseFs`, `wedgeBaseFs`):
   plain colours or PBR materials selected at compile time.
2. Light map: multiply-blended ground/city/box/wedge pass
   (`srcFactor: "dst", dstFactor: "zero"`).
3. Radiosity: additive pass on top of the light map (`one/one`), only
   built when both `lightmap` and `radiosity` are enabled.
4. Haze: alpha-blended ground/city pass; skipped when disabled.
5. Specular glare: building specular source rendered to an off-screen
   texture (buildings only, masked per material so matte surfaces like
   brick/stone/plaster/terrain emit none), then an unrolled outer-ring
   convolution pass (no centre tap) added to the canvas.
6. Bloom filter (final stage, **Bloom Filter** checkbox): the scene is
   rendered to an off-screen scene texture, bright areas are extracted at
   half resolution, blurred with separable 9-tap Gaussian passes, and
   composited back over the scene onto the canvas. The
   source pass stays depth-aware at full resolution; when the light
   effect resolution is reduced (1/2/4) it uses a matching reduced-size
   depth buffer populated by a depth-only prepass.

`WorldView.applyConfig()` rebuilds the ground/box/wedge/highlight
pipelines and glare kernel variant on configuration changes; the glare
resolution and light-map resolution changes only recreate their
off-screen targets / re-bake once when the resolution actually changes.
`MaterialResources` is never recreated.

## Settings UI

The navbar settings panel opens with a live **FPS** counter at the top
and exposes the existing checkboxes plus:

- **Kernel smoothing** checkbox + 1×1 / 3×3 / 5×5 slider, default 3×3
  (effective kernel 1×1 when off).
- **Light FX resolution** checkbox + reversed slider running coarse to
  fine: 4×4 quarter / 2×2 half / 1×1 full, defaulting to 2×2 half for
  both the light maps and the glare pass (effective full resolution when
  off).
- **Shadow** slider (0–100): ambient runs from 50% at 0 shadow down to
  0% at full shadow (default 76 → 12% ambient).
- **Light** slider (10–80%): sets the radiosity power uniform
  (`material.light.z`, default 64%).
- **Animation** checkbox + framerate slider: steps 0, 1/16, 1/8, 1/4,
  1/2, 1 (0%, 6.25%, 12.5%, 25%, 50%, 100%), default 25%. Compile-time grass/water animation variant; when
  off/0% the renderer only renders on demand (camera, resize, settings,
  buildings/terrain changes) and reuses the retained still image; the
  placement highlight is drawn as a post-effect overlay over that still.

`CityViewHandle` exposes `graphicsSettings()`, `setKernelSmoothing()` and
`setLightResolution()`; `game.tsx` polls while the panel is open.

## Frustum culling and 3-level mipmaps

- Buildings are CPU frustum-culled per frame: `BoxClump` and `WedgeClump`
  keep the full instance source, test each part's bounding sphere against
  the six view-frustum planes (`frustumPlanes` / `sphereCulled` from
  imperfect-graphics), and upload only the visible instances for all
  passes (base, light map, radiosity, glare depth/source).
- Ground is split into 32×32-tile chunks with per-chunk index ranges and
  bounding spheres; only chunks intersecting the view frustum are drawn.
  City overlays and the claim grid are skipped when the 48×48 plot is
  outside the frustum.
- PBR material texture arrays (albedo/normal/roughness, 48×48) generate 3
  mip levels at load and sample them with distance-based LOD.
- Direct light maps and radiosity maps are baked with a 3-level mip chain
  (full, half, quarter) and sampled trilinearly with manual unfilterable
  `textureLoad` across the 3 levels.
- Defaults: kernel smoothing 3×3, light FX resolution 2×2 half, Shadow 40
  (30% ambient), Light 40%.

## Realistic low-poly building and boat materials

Geometry stays low-poly; architectural detail comes from the expanded
31-material PBR palette and per-material feature maps:

- New materials: pale stone masonry, red clay roof tiles, slate roof,
  corrugated metal, white plaster, cream stucco, dark timber, striped
  canvas awning, farm crops, park lawn, stadium pitch, red/blue painted
  boat hulls, marine white, red/navy/teal painted metal, gold trim,
  charcoal plaster and white paint.
- Feature maps add tall stone windows, shuttered stucco windows, gold
  cinema windows, terracotta skylight, portholes/windows with hull
  stripes, stadium field markings, park paths and parking bay paint.
- Per-kind assignment gives each building and boat its own realistic
  wall/roof palette (stone/slate civic buildings, brick/clay houses,
  timber/canvas market, industrial concrete/corrugated works, glass mall
  entrance, painted marine vessels, etc.).

## Feature map screen prepass

- Each PBR material has a 48×96 feature map (crisp nearest-sampled):
  top half = side-wall windows layout, bottom half = front-wall windows
  plus entrance door; the wood material is warm brown timber, and doors
  vary by wall material (wood, glazed, roller, gold-framed).
- A camera-space feature-map prepass renders ground, city overlays,
  boxes and wedges into an off-screen `rgba8unorm` screen texture,
  resolving each fragment to its final material layer index.
- All later material effects (base PBR, radiosity, glare) read that
  screen-space feature map via `textureLoad` instead of resampling the
  feature-map textures. The **Feature Map** checkbox selects the
  compile-time variant (off uses base part materials).

## Self-shadows

- The direct light map and radiosity bake accumulate five jittered sun
  directions (centre + four 4° offsets in the sun's tangent plane), then
  run a 7×7 log-normal ring-kernel smoothing pass at bake time, so baked
  light-map shadow edges are soft even with kernel smoothing off.
- `ShadowMap` renders one orthographic 1024² depth32float sun-depth map
  over all building box/wedge parts from the single main sun direction,
  re-baked only when buildings, relief or the sun direction change.
- Building light/glare shaders apply that single self-shadow map with a
  3×3 smoothing kernel [1 2 1; 2 4 2; 1 2 1]/16 and surface bias
  (`materialSelfShadow`), so roofs, walls and towers shadow themselves.
- The ground light-map bake no longer skips an owner's own OBBs inside its
  footprint; ground at building contact is shadowed by the building parts
  instead of leaving a bright detached seam (building surfaces use the
  self-shadow map rather than the ground map).

## Determinism

- All PBR material maps are generated deterministically from static SVG
  definitions and rasterized once during `MaterialResources.create`.
- `LightMapController` keys requests by seed, plot origin, sun direction,
  buildings, flats, resolutions and radiosity passes, so identical state
  never re-bakes; resolution changes trigger one deterministic re-bake.
- No texture work runs on a timer or per frame.

## Verification

- `imperfect-graphics`: web and Node tsconfigs clean.
- `app`: `tsc --noEmit` clean; vitest 70/70 (including
  `tests/render-variants.test.ts` checking variant omission, unrolled
  non-zero kernels and relief/flat terrain codegen); economy-check
  74/74; no-autoplace-check; `next build` clean.
- Headless Chrome WebGPU: every settings checkbox toggled off/on, both
  sliders stepped through all values, and kernel/light-resolution
  checkboxes toggled with zero console or WebGPU validation errors; pixel
  captures differ across kernel sizes, light resolutions, PBR, relief,
  light map, glare and haze.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
