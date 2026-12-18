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
2. **SVG textures** — `Texture.fromSVG` against the app rasterizer seam with
   a one-time mip chain; textured box/wedge clumps sampling a per-kind atlas
   with UVs + per-instance atlas index while keeping the instanced draw and
   normal·sun shading; Syndinerd authors SVG artwork per building kind and
   rasterizes it once at startup.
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
  compute mip chain / dispose), `TextureCache` (id → render-once texture),
  `Material` (base colour + texture + lightmap/radiosity bindings),
  `createSampler`, and `WGSL_MATERIAL` (group-1 bindings + manual bilinear
  r32float sampling + normalized 5×5 convolution kernel
  `[0 0 1 0 0; 0 1 2 1 0; 1 2 4 2 1; 0 1 2 1 0; 0 0 1 0 0]/20` + atlas
  sampling).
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

- `app/src/render/textures/building-svgs.ts` — authored 4×2 SVG atlas
  (plaster/timber, stone + arched windows, stained glass, market awnings,
  yard planks/crates, car-park bays, dock planks, boat hull) and
  `app/src/render/textures/svg-rasterizer.ts` — Image + 2D canvas seam.
- `app/src/render/materials.ts` — `MaterialResources` owns the atlas
  `Texture` (rasterized once at startup, mipmapped once), dummy maps,
  group-1 layout/bind group and `MaterialParams` uniform (plot rect, flags,
  map sizes, gain, ambient floor, atlas grid).
- `app/src/render/lightmap.ts` — `LightMapController` builds the 48×48
  ground mesh from `TerrainField` (same noise/cuts/relief as the GPU),
  building OBBs from the templates (owner footprint margin prevents
  self-shadowing), and coalesces on-demand bakes (480² direct + 48²
  radiosity, scale 12, 20% ambient floor).
- `app/src/render/{ground,box,wedge}-clump.ts` — group-1 material
  bindings; textured atlas sampling with per-instance atlas index;
  `albedo × L` in linear space with `L = clamp(Ld·gain + 2·Lb·gain +
  ambient, 0, 1)` (direct stays full strength; radiosity is amplified;
  roof/slope specular reflects the sun into the camera with grain-modulated
  reflections and a thin sunlit dust sheen); ground/city
  overlays and buildings all receive shadows; debug
  views `/show lightmap` (index 8) and `/show radiosity` (index 9);
  fixed box normals (the old cube normal table had the ±Y/±Z faces
  swapped, which only became visible once lighting stopped being
  ambient-dominated).
- `app/src/render/{templates,world-view}.ts` — atlas index in instance
  `v3.y`; `WorldView` owns `MaterialResources` + `LightMapController`,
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
and radiosity. The SVG atlas is now 4×5 (20 cells) covering all 20 kinds:
existing 0–7, industry 8–10, civic services 11–14, leisure 15–17,
waterfront/motoring 18–19; unknown kinds still fall back to cell 0.
