# keep-outside-dark-with-lightmap

## Goal

Keep the surrounding world darkened while the light map is active, and remove
only the extra brightness inside the 48×48 claim patch (the claim highlight
delta should be zero when the light map is on).

## Current behaviour

`groundFs` uses `dim = select(1.0, select(0.5, 1.0, inClaim), highlight)`:
with the light map on, `highlight` is false, so `dim = 1.0` everywhere and the
outside darkening disappears.

## Expected result

- Light map off / unfounded: outside claim darkened to 0.5, inside claim at
  1.0 (old way).
- Light map on: `dim = 0.5` everywhere — outside stays darkened, inside claim
  gets no extra highlight (delta zero) before the light-map passes apply.

## Likely files

- `app/src/render/clumps/ground-shader.ts`
