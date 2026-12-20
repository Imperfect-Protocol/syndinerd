# chat-fold-state-after-placement

## Goal

After placing a building in map-pick mode, the chat console must return to the
folded/open state it had before the pick began.

## Current behaviour

`Game`'s `send` callback reads `open` when a placement pick starts, but its
`useCallback` dependency list omits `open`. The closure therefore keeps the
initial `open = true` value; if the user folded the console before sending a
build command, the pick still records "was open", and `placeCity` opens the
console again after placement.

## Expected result

- Folding the console, then sending a build command and placing the building,
  leaves the console folded.
- Sending with the console open still restores it to open after placement.
- `send` captures the current `open` state (add `open` to its dependencies).

## Likely files

- `app/src/components/game.tsx`
