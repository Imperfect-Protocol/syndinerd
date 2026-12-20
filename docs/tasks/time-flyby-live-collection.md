# time-flyby-live-collection

## Goal

`/time flyby` must run exactly the same real-time flyby animation as
`/demo flyby`, collecting per-frame render timings while it flies, then
displaying the same stats format when the flyby ends (or is stopped).

## Current behaviour

`WorldView.timeFlyby()` synchronously samples 50 poses along `FlybyPath` and
restores the camera, so it does not perform the real `/demo flyby` motion.

## Expected result

- `WorldView.timeFlyby()` starts the real flyby via `startFlyby()` and returns
  a promise resolved when the flyby ends/cancels/stops.
- During active flyby frames, `WorldView.render()` records each full frame's
  duration (start through GPU completion) into the timing session.
- `updateFlyby()` completion, `stopFlyby()` and `cancelFlyby()` all finish the
  timing session and resolve with `{ framesMs, frameCount, frameTimesMs }`.
- `/time flyby` prints the same frame total/average + percentile lines.

## Likely files

- `app/src/render/world-view.ts`
- `docs/tasks/time-flyby-command.md` (reference)
