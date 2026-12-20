# terrain-noise-salt-sync

## Goal

Keep the CPU terrain field and its GPU/WGSL twin on the same noise salts so
that building placement (which trusts the CPU field) matches the drawn
ground and `/show` maps.

## Current behaviour

`TerrainField` derives its four lattice salts as `seed * mul + add`
(`low 3/5`, `mid 7/11`, `fine 11/3`, `ore 5/7`). The WGSL terrain law in
`render/terrain-wgsl.ts` still hardcodes the old salts (`s + 101`,
`s + 202`, `s + 303`), and `render/ground-clump.ts` hardcodes the old ore
salt (`s + 404`). The two fields therefore sample different noise: the
ground is drawn from one world while placement validates against another,
so the preview/placement lands on the wrong-looking terrain.

## Expected result

- One definition of the salt schedule, in `lib/world/terrain.ts`.
- `TerrainField`, `TERRAIN_WGSL.fieldHeight` and the ground clump's ore
  field all derive their salts from that definition.
- Changing the schedule reseeds CPU and GPU together; placement stays
  aligned with the rendered ground and `/show` maps.
- No visual change relative to the current (intended) reseeded graphics.

## Constraints

- Keep the current seed schedule introduced by the user (`3/5`, `7/11`,
  `11/3`, `5/7`); do not revert it.
- The render-only mottle noise (`s + 909`) has no CPU twin and stays as is.
- Preserve the WGSL value-noise law (same `hash01(ix + salt, iy - salt)`).

## Files

- `app/src/lib/world/terrain.ts` — shared `NOISE_LAYERS` schedule.
- `app/src/render/terrain-wgsl.ts` — interpolate the schedule.
- `app/src/render/ground-clump.ts` — ore field uses the shared schedule.

## Delivered implementation

- `terrain.ts` — new exported `NOISE_LAYERS`: per layer `mul`, `add`
  and `cells` (`low 3/5`, `mid 7/11`, `fine 11/3`, `ore 5/7`).
  `TerrainField` builds all four noises from it.
- `terrain-wgsl.ts` — imports `NOISE_LAYERS`; a `layerSalt(s, mul, add)`
  helper reproduces `seed * mul + add`; `fieldHeight` interpolates the
  same cells and multipliers (`s * 3 + 5`, `s * 7 + 11`, `s * 11 + 3`)
  instead of the old `s + 101/202/303`.
- `ground-clump.ts` — the ore colour field uses
  `layerSalt(s, 5, 7)` at the shared ore cell count instead of `s + 404`.

## Verification

- `tsc --noEmit` clean in `syndinerd/app`.
- Dev server reloaded with no console or shader-compilation errors.
- In-browser on `?demo=1`: with `/show watermap` the ground shows water
  where the CPU field says water; back on composite, clicking a rendered
  grass tile in the claim placed a Private House ("rises at the southern
  water's edge"), while clicking a rendered water tile produced no
  placement. CPU placement and the drawn terrain now agree.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
