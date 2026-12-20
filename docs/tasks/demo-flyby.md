# demo-flyby

## Goal

Add a `/demo flyby` chat UI command that runs a slow, cinematic figure-eight
camera flyby over the town: the view sweeps all the way around from every
direction, rising higher and pulling farther out on the outer lobes, then
swooping closer and lower through the centre.

## Current behaviour

There is no flyby / demo command. Camera controls are manual pan, orbit,
zoom and the `centre` / `goto` commands.

## Expected result

- `/demo flyby` (and bare `/demo` for the list) is a client-side UI command
  that never touches the economy.
- A pure `FlybyPath` produces the trajectory pose at elapsed time:
  - the camera always looks at the claim centre (town centre when founded,
    current focus when unfounded),
  - yaw makes one full slow 360° rotation over the ~72 s loop so every side
    of the town is shown,
  - zoom and elevation trace a two-lobed figure-eight in distance/height:
    far and high on the lobes, close and low at the waist,
  - smooth ~3.6 s blend in from and out to the camera pose saved at start.
- `WorldView` drives the flyby every animation frame even when the animation
  setting is off, renders full frames (no stride skipping), and restores the
  saved camera when it finishes. Dragging, scrolling, `centre`, `goto` or
  starting placement cancels it.

## Likely files

- `app/src/render/flyby/flyby-path.ts`
- `app/src/render/world-view.ts`
- `app/src/components/city-view.tsx`, `city-view-types.ts`
- `app/src/lib/commands/ui/{types,parser,runner,demo-command}.ts`
- `app/tests/flyby-path.test.ts`
