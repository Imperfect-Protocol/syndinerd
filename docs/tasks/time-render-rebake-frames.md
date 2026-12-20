# time-render-rebake-frames

## Goal

`/time render` should report two measurements:

- 1 full re-render (including a fresh light/shadow bake, like a
  state-changing frame),
- 20 normal full frames render time.

All measured times formatted to three decimals (`0.000`).

## Current behaviour

`/time render` forces one full scene render and reports a single millisecond
value.

## Expected result

- `WorldView.timeFullRender()` returns `{ fullMs, framesMs, frameCount }`:
  - clears/requests the light maps, marks the shadow map dirty, forces one
    full render, awaits GPU completion, times that as `fullMs`;
  - renders 20 normal full frames (`renderDirty = true` before each, maps now
    cached), awaits GPU completion, times the batch as `framesMs`.
- `TimeCommand` replies with both values (plus average ms/frame), all to
  three decimals.

## Likely files

- `app/src/render/world-view.ts`
- `app/src/components/city-view-types.ts`
- `app/src/lib/commands/ui/time-command.ts`
