# hide-claim-highlight-with-lightmap

## Goal

Turn off the 48×48 claim-area brightness highlight while the light map is
rendering, so it no longer mixes with the light map. The claim grid stays
visible, and the highlight returns when the light map is not active (for
example before founding or when the light map feature is disabled).

## Current behaviour

`groundFs` dims ground outside the claim (`select(0.5, 1.0, inClaim(...))`),
which makes the 48×48 claim look bright. That highlight is part of the base
ground colour and therefore remains underneath the light-map multiply and
radiosity additive passes.

## Expected result

- When the light map is actually active (`config.lightmap` on and a baked map
  exists), the claim highlight is disabled (`dim = 1.0` everywhere); the grid
  still draws.
- When the light map is inactive (unfounded or `/disable lightmap`), the
  highlight is restored.
- The highlight flag rides the existing material uniform `extra.x`; no new
  pipeline variants are needed.

## Likely files

- `app/src/render/materials.ts`
- `app/src/render/clumps/ground-shader.ts`
- `app/src/render/world-view.ts`
