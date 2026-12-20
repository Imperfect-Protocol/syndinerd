# pbr-materials-split

## Goal

Create `app/src/render/textures/pbr/materials/` and split
`app/src/render/textures/pbr/material-maps.ts` into one file per PBR material,
each holding all maps of that material.

## Current behaviour

- `material-maps.ts` defines all 32 materials' albedo, normal and roughness SVG
  maps in one 829-line file, plus shared generators and the `PBR_MATERIALS`
  table.

## Expected result

- `materials/` holds 32 kebab-case material files (`dark-red-brick.ts`,
  `white-grey-concrete-smooth.ts`, …), each exporting one
  `PbrMaterialDefinition` with its albedo/normal/roughness maps.
- Shared generators (`plasterAlbedo/Normal/Rough`, `paintedPanels`) live in
  `pbr/material-helpers.ts`.
- `material-maps.ts` aggregates the 32 definitions into the same ordered
  `PBR_MATERIALS` record; generated map strings stay byte-identical.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
