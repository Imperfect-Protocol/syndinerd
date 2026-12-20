# time-render-command

## Goal

Add `/time render` UI command that forces a full scene re-render (same path as
a "next day" render, bypassing the retained still) and reports the measured
render time in milliseconds formatted to three decimals (`0.000`).

## Current behaviour

No `/time` command exists. Full renders happen only when state changes set
`renderDirty` (or animation/flyby is active), and the retained still is
re-presented otherwise.

## Expected result

- Parser accepts `/time [target]`; bare `/time` or unknown targets explain
  `render` is the available target.
- `WorldView.timeFullRender()` sets `renderDirty = true`, runs `render(now)`,
  awaits `queue.onSubmittedWorkDone()` when available, and returns elapsed
  milliseconds.
- `TimeCommand` awaits the measurement and replies e.g.
  `Full re-render: 0.000 ms.`
- `runUiCommand` becomes async; `game.tsx` awaits its replies.

## Likely files

- `app/src/lib/commands/ui/{types,parser,runner,time-command}.ts`
- `app/src/lib/commands/ui-commands.ts`
- `app/src/components/game.tsx`
- `app/src/components/city-view.tsx`, `city-view-types.ts`
- `app/src/render/world-view.ts`
