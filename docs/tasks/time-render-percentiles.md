# time-render-percentiles

## Goal

`/time render` should report per-frame timing percentiles for the 50-frame
benchmark: 5th, 25th, 50th, 75th and 95th percentiles, all formatted `0.000`.

## Current behaviour

The 50 normal frames are queued together and only the total/average time is
reported.

## Expected result

- `WorldView.timeFrames()` times each frame individually (awaiting GPU
  completion after each frame) and returns the sample list.
- `RenderTimings` carries `frameTimesMs`.
- Pure `percentile()` helper computes the requested percentiles; `TimeCommand`
  prints total/average plus `5%`, `25%`, `50%`, `75%`, `95%` per-frame values
  in ms to three decimals.
- Add a unit test for the percentile helper.

## Likely files

- `app/src/render/world-view.ts`
- `app/src/render/frame-stats.ts`
- `app/src/lib/commands/ui/time-command.ts`
- `app/tests/frame-stats.test.ts`
