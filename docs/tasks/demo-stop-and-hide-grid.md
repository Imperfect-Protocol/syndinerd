# demo-stop-and-hide-grid

## Goal

- `/demo stop` ends the flyby demo and restores the camera to the pose it had
  before the demo started, returning the player to normal building mode.
- While the flyby demo is active, hide the claim grid.

## Current behaviour

`/demo` only supports `flyby`; dragging/scrolling cancels the flyby at its
current pose, and the claim grid stays visible (at 50% after founding) during
the flyby.

## Expected result

- `/demo stop` calls `WorldView.stopFlyby()`, which restores the saved camera
  pose and requests a render; bare `/demo` lists both `flyby` and `stop`.
- While `WorldView.flyby !== null`, `syncMaterials()` sets grid fade to `0`
  so the grid draws with zero alpha; it returns to `0.5` when founded / `1`
  when unfounded after the demo ends.

## Likely files

- `app/src/render/world-view.ts`
- `app/src/components/city-view.tsx`, `city-view-types.ts`
- `app/src/lib/commands/ui/demo-command.ts`
