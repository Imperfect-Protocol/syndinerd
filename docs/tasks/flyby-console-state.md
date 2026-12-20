# flyby-console-state

## Goal

- `/demo flyby` hides (folds) the chat console while the flyby runs.
- `/time flyby` hides it while timing, then restores the console to the
  folded/open state it had before the flyby began.
- `/demo stop` also restores the saved console state.

## Current behaviour

Both flyby UI commands leave the chat console in its current state.

## Expected result

- `Game` tracks `consoleBeforeFlyby` (ref, like the placement-pick memory):
  - on `/demo flyby` or `/time flyby`, remember `open` once and `setOpen(false)`;
  - after `/time flyby` resolves (or `/demo stop`), restore `setOpen(true)` if
    it was open before and clear the saved state.

## Likely files

- `app/src/components/game.tsx`
