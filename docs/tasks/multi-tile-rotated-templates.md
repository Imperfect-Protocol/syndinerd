# multi-tile-rotated-templates

## Goal
Buildings take more than one tile, defined ONCE canonically per kind and
rotated 90/180/270° over the vertical axis on the GPU (user requirement:
"define one template geometry for each, and just use transform matrix to
rotate").

## Templates (canonical, anchor = min corner, tile units)
- **house 3×2** — white walls (0.93,0.93,0.89) h0.85; dark red gable roof.
- **town hall 7×3** — grey walls h0.95, two dark grey roof wedges, higher
  1×3 tower element at 0-based column 3 (= user's 1-based "4,1", col/row
  swap assumed and stated) with its own roof wedge.
- **church 5×5** — white body h0.9, red gable roof, tall 1×1 tower at
  1-based cell (3,1) rising through the roof to h3.0 with red spire.
- **market 9×9** — 9 merchant stands (2×1, h0.35) in a loose 3×3 with
  goods colours (meat red, fish pink, vegetable green, bread yellow,
  clothes grey, home brown); every 3rd stand raised into a booth with an
  awning wedge; 4 brown crates; central well.
- **yard 2×2** — shed + dark roof.
- **dock / fishboat 1×1** — simple deck / hull+cabin.

## Implementation
- `src/render/templates.ts` — canonical templates; `expandBuildings()`
  flattens parts into 48-byte instances:
  v0=(centerX, centerY, rot, zBase), v1=(relX, relY, sizeX, sizeY)
  (rel = part centre relative to the footprint centre, canonical),
  v2=(height, r, g, b). Caps: 2048 boxes, 1024 wedges.
- `src/render/box-clump.ts` — rewritten for 48-byte instances; cube
  corners offset by rel, rotated by `rot2(v, k)` 90° steps in the vertex
  shader; normals rotated the same way; deterministic colour jitter.
- `src/render/wedge-clump.ts` — NEW: gable-roof prism, ridge along
  canonical X, 18 non-indexed verts (2 slopes ×6 + 2 gables ×3),
  function-local arrays indexed by vertex_index (the proven draw
  pattern), z = zBase + p.z·height.
- `src/lib/economy/god.ts` — `Building.rot`, `PendingProposal.rot`;
  footprint-aware `findSpot` (every tile of the rotated footprint must be
  in-bounds, non-water, buildable and unoccupied; facing chosen
  deterministically via hash order among the rots that fit);
  `layPlaza` paves the rotated footprint plus a 1-tile ring;
  occupancy computed over whole footprints.
- `src/components/city-view.tsx` — passes buildings straight through
  (FOOTPRINTS/BuildingBox mapping deleted); FIX: buildings are now pushed
  to the renderer once the async `WorldView.create` resolves
  (buildingsRef), closing a mount race where the ?demo=1 snapshot landed
  before the GPU view existed.

## Result
tsc clean, next build clean, prod server on :3100, ?demo=1 renders the
market stands, town hall + roofs, dock and boat; end state POP 8,
DAY 2, 6,184 credits.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
