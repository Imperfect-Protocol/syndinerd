# time-flyby-command

## Goal

Add `/time flyby` to benchmark rendering along the flyby trajectory and report
per-frame timings in the same format as `/time render` (frame total/average
plus 5/25/50/75/95% percentiles).

## Current behaviour

`/time` supports only `render`.

## Expected result

- `WorldView.timeFlyby(frameCount = 50)` samples `FlybyPath` across the loop,
  renders each pose as a full frame (awaiting GPU completion per frame),
  restores the saved camera afterwards, and returns `{ framesMs, frameCount,
  frameTimesMs }`.
- Grid stays hidden during the timed flyby frames.
- `CityViewHandle.timeFlyby()` exposes it; `TimeCommand` handles `flyby` and
  prints total/average plus the same percentile line.

## Likely files

- `app/src/render/world-view.ts`
- `app/src/components/city-view.tsx`, `city-view-types.ts`
- `app/src/lib/commands/ui/time-command.ts`
