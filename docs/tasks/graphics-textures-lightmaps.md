# graphics-textures-lightmaps

Master guidance: `/Users/sadhbh/.opencode/plan/IMPERFECT_GRAPHICS_MASTER.md`
(chapters `ig-g0-foundations`, `ig-g1-svg-textures`, `ig-g2-lightmap`,
`ig-g3-radiosity`).

## Goal

Bring the Imperfect Graphics library up to the textures + GPU lightmap
milestone and wire it into Syndinerd:

1. **Foundations** — extended structural WebGPU types (`writeTexture`,
   `copyExternalImageToTexture`, texture view/mip/sampler options, storage
   texture usage); `Texture` / `Material` / `TextureCache` in
   `imperfect-graphics/src/textures/` (DOM-free, rasterization behind an
   app-supplied callback); `"uv"` vertex channel with per-channel attribute
   formats and UVs emitted by `BoxGeometry`, `ConeGeometry`, `QuadGeometry`;
   a one-shot `BakeQueue` in `core/`; dual tsconfig typecheck (web + Node
   no-DOM).
2. **SVG textures → PBR materials** — `TextureArray.fromSVGs` against the
   app rasterizer seam; 10 SVG-authored PBR materials (albedo + normal +
   roughness) rasterized once at page load at **48×48** into three GPU
   texture arrays; textured box/wedge clumps sample the PBR maps with UVs +
   per-instance material layer while keeping the instanced draw.
3. **Direct light map** — `LightMapBaker.bakeDirect`: per-texel UV→surface
   bilinear mapping over a mesh grid, ray toward the directional sun,
   ray–OBB slab tests + terrain heightfield ray-march self-occlusion,
   `Ld = V · max(0, N·L)` written to an `r32float` storage texture, submitted
   once on demand (not per-frame), locked until the next bake. Renderers
   sample the map in linear space (`color = albedo × L`) with debug views.
4. **Radiosity** — `LightMapBaker.bakeRadiosity`: lower-res bounce map,
   first occluder hit along the light ray, `E = B_s · cos_s · cos_r /
   (π (r²+ε)) · A_s`, `B_r = ρ_r · E`, both cosines + source area +
   reflectance, clamped energy, Jacobi ping-pong passes (default 2–4).
   Shaders combine `L = clamp(Ld + Lb, 0, 1)` with a separate ambient floor.

## Current behaviour (before this task)

- `imperfect-graphics` has no texture/material layer; `Vertices` hardcodes
  `float32x3` attributes for `position`/`normal`; `BoxGeometry` has no UVs.
- Syndinerd buildings are flat-coloured instanced boxes/wedges shaded by
  `normal·sun`; ground uses a CPU-side look with no GPU shadow/light map.
- `types.ts` declares storage texture binding entries but there is no
  storage-texture or `writeTexture` path in the library.

## Expected result / constraints

- Library stays zero-dependency and DOM-free; shared modules must compile
  with a Node tsconfig that has no DOM lib (`tsconfig.node.json`).
- Existing perspective and isometric rendering, `RenderFeatures` toggles,
  and `/show` debug maps keep working.
- Bakes run only when requested (building/flat/sun change), never per frame;
  SVG rasterization + mip generation run once and are cached.
- Syndinerd: `/show lightmap` and `/show radiosity` debug views;
  `/enable`/`/disable lightmap` and `/enable`/`/disable radiosity` toggles;
  buildings cast directional shadows onto ground, roads/concrete and other
  buildings; faces pointing away from the sun are dark; re-bake on placement.
- Typecheck clean for app and library (both tsconfigs), `next build` clean.

## Likely files

- `imperfect-graphics/src/types.ts`, `core/bake-queue.ts`,
  `core/wgsl.ts`, `scene/vertices.ts`, `geometries/*.ts`,
  `textures/*.ts`, `bake/light-map-baker.ts`, `index.ts`,
  `tsconfig.json`, `tsconfig.node.json`, `package.json`.
- `app/src/render/materials.ts`, `app/src/render/lightmap.ts`,
  `app/src/render/textures/*`, `app/src/render/{ground,box,wedge}-clump.ts`,
  `app/src/render/{templates,world-view}.ts`,
  `app/src/components/city-view.tsx`, `app/src/app/page.tsx`.

## What changed

### imperfect-graphics

- `src/types.ts` — `TEXU.STORAGE_BINDING`; `writeTexture` /
  `copyExternalImageToTexture` on `WgpuQueue`; texture `mipLevelCount` /
  `dimension` / `sampleCount`, `WgpuTexture.createView(descriptor)`,
  full sampler options, `WgpuExternalImage`, `WgpuCanvasElement` (removes
  the last DOM type from shared modules).
- `src/textures/` — `Texture` (create / fromImage / fromSVG / one-shot
  compute mip chain / dispose), `TextureArray` (layered 2D texture +
  `fromSVGs`), `TextureCache` (id → render-once texture), `Material`,
  `createSampler`, and `WGSL_MATERIAL` (group-1 PBR texture-array bindings
  + manual bilinear r32float sampling + normalized 5×5 convolution kernel
  `[0 0 1 0 0; 0 1 2 1 0; 1 2 4 2 1; 0 1 2 1 0; 0 0 1 0 0]/20` + PBR
  albedo/normal/roughness sampling and cotangent-frame normal mapping).
- `src/scene/vertices.ts`, `src/geometries/*` — `"uv"` vertex channel with
  per-channel formats; UVs emitted by `BoxGeometry`, `ConeGeometry`,
  `QuadGeometry`; `Geometry.vertexData()` / `indicesOf()`.
- `src/core/bake-queue.ts` — `BakeQueue` one-shot encoder (`enqueue` +
  `flush` / `run`), separate from the per-frame `KernelQueue`.
- `src/bake/light-map-baker.ts` — `LightMapBaker` + `LightMapTexture`:
  `bakeDirect` (grid UV→surface bilinear, ray–OBB slab tests with owner
  footprint self-occlusion skip, terrain heightfield ray-march,
  `Ld = V · max(0, N·L)`, r32float storage texture, one submit) and
  `bakeRadiosity` (first-hit source energy, both cosines, `A_s`, `π`,
  reflectance, energy clamp, Jacobi ping-pong passes, default 48² × 3;
  also stores a lower-resolution ray-traced direct shadow term alongside
  bounce fill).
- `tsconfig.node.json` (no DOM lib) + `package.json` typecheck runs both
  web and Node configs; `tsconfig.json` no longer needs `@webgpu/types`.

### Syndinerd

- `app/src/render/textures/pbr-materials.ts` — 10 SVG-authored PBR
  materials (`dark_red_brick`, `dark_grey_metal_roof`,
  `white_grey_concrete_smooth`, `white_grey_concrete_rough`,
  `plains_grains`, `dark_red_wood`, `dark_grey_tarmac`, `dark_brown_mud`,
  `dark_green_grass`, `dark_blue_wavy_water`) with albedo, tangent-space
  normal and roughness SVGs; `svg-rasterizer.ts` is the Image + 2D canvas
  seam.
- `app/src/render/building-materials.ts` — per-kind/per-part material
  assignment: Town Hall = smooth concrete walls + dark metal roof; House =
  dark red brick + dark metal roof; ground-cover overrides for farm/park/
  stadium/car-park; sensible defaults for the remaining kinds.
- `app/src/render/materials.ts` — `MaterialResources` rasterizes all 30
  SVGs **once at page load** at 48×48 into three `TextureArray`s (albedo /
  normal / roughness), owns dummy light maps, the group-1 layout/bind group
  and `MaterialParams` uniform (plot rect, flags, map sizes, gain, ambient
  floor). Nothing re-rasterizes after load.
- `app/src/render/lightmap.ts` — `LightMapController` builds the 48×48
  ground mesh from `TerrainField` (same noise/cuts/relief as the GPU),
  building OBBs from the templates (owner footprint margin prevents
  self-shadowing), and coalesces on-demand bakes (480² direct + 48²
  radiosity, scale 12, 20% ambient floor).
- `app/src/render/clumps/{ground,box,wedge}-clump.ts` — group-1 material
  bindings; PBR albedo/normal/roughness sampling with per-instance
  material layer (ground also blends dark green grass and animated dark
  blue wavy water PBR albedo/normal into the terrain); cotangent-frame
  normal mapping; `albedo × L` in linear
  space with `L = clamp(Ld·gain + 1·Lb·gain + ambient, 0, 1)` (direct
  stays full strength; radiosity power 1.0, half the earlier 2× boost;
  roughness drives
  roof/slope specular with grain-modulated reflections and a thin sunlit
  dust sheen); ground/city overlays and buildings all receive shadows;
  debug views `/show lightmap` (index 8) and `/show radiosity` (index 9);
  fixed box normals (the old cube normal table had the ±Y/±Z faces
  swapped, which only became visible once lighting stopped being
  ambient-dominated).
- `app/src/render/{templates,world-view}.ts` — material layer index in
  instance `v3.y`; `WorldView` owns `MaterialResources` + `LightMapController`,
  requests a bake on `setBuildings` / `setFlats` / `setTerrain` /
  `setSunDirection`, applies it before the next frame, and exposes
  `setFeature("lightmap" | "radiosity" | "textures", on)`.
- `app/src/components/city-view.tsx`, `app/src/app/page.tsx` —
  `/enable` / `/disable lightmap|radiosity|textures`; `/show` lists the
  new debug maps.

## Verification

- `imperfect-graphics`: `tsc --noEmit` (web) and `tsc --noEmit -p
  tsconfig.node.json` (Node, no DOM) both clean.
- `app`: `tsc --noEmit` clean; `next build` clean; `economy-check.mts`
  28/28.
- Headless Chrome (`--headless=new --enable-unsafe-webgpu`) with local
  backend (`NEXT_PUBLIC_CONVEX_URL=`): demo town advanced 8 days shows
  textured completed Town Hall/House, directional shadows on terrain and
  city overlays, `/show lightmap` lit/shadow map, `/show radiosity` fill
  blob behind the house, `/disable lightmap|radiosity|textures` visibly
  change the render, and building placement (`build a house at 5,5`)
  triggers a re-bake — zero WebGPU errors or warnings.

## Merge with `origin/syndinerd-convex` (2026-12-18)

Merged `origin/syndinerd-convex` (`96506c6`) into `syndinerd-graphics` and
resolved the conflicts:
- `render/templates.ts` now keeps main's `buildings/` imports and only the
  GPU expander (with our atlas index in `v3.y`).
- `world-view.ts` / `ground-clump.ts` keep main's `serverheightmap` (6) /
  `clientheightmap` (7) debug maps, binding-6 patch-height texture, seed
  reseed, relief feature and `/show caps`; our lightmap/radiosity are
  indices 8/9 and `lightmap` / `radiosity` / `textures` were added to the
  main feature table and caps list.
- `city-view.tsx` keeps main's handle surface; `page.tsx` now just mounts
  `SyndinerdApp` (main's command handling already routes `/show` and
  `/enable`/`/disable` to `WorldView`).
- Verified after merge: app `tsc --noEmit`, vitest 30/30, economy-check
  28/28, no-autoplace-check, `next build`, and headless WebGPU run with
  `/show lightmap|radiosity|clientheightmap|serverheightmap`, `/show caps`,
  `/disable lightmap` and `/disable|enable relief` — zero WebGPU errors.

Merged `origin/syndinerd-convex` (`e8445fd`, "Big refactor and new
buildings") on 2026-12-18: resolved conflicts in `render/clumps/*`,
`templates.ts`, and `WORK.md`, keeping main's clump/overlay policy
refactor, CPU hover picking (no GPU pick pass), 20 building kinds and
UI/economy refactors alongside the material bindings, textures, lightmap
and radiosity. The old per-kind SVG atlas was then replaced by the PBR
material system above (10 materials × albedo/normal/roughness at 48×48,
rasterized once at page load); every one of the 20 building kinds maps to
a PBR material pair in `building-materials.ts`.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
