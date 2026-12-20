# hover-balloon-after-drag

## Goal

Restore hover building picking (pointer cursor + balloon) as soon as the
pointer moves after a map drag ends, without requiring an extra click first.

## Current behaviour

`WorldView.onPointerDown` sets `dragMoved = false`; once the pointer travels
more than 4 px, `onPointerMove` sets `dragMoved = true` and pans the camera.
`onPointerEnd` clears `dragPointer` and the `.dragging` class but leaves
`dragMoved` set. Every later hover move is gated by
`else if (this.onInspect && !this.dragMoved)`, so picking stays off until the
next `pointerdown` resets the flag — the user sees no `hover-object` cursor
and no balloon after a drag until they click once.

## Expected result

- Dragging the map still suppresses picking while the drag is active.
- On pointerup, the drag is finished: the next pointer move resolves the
  object under the cursor, toggles `.hover-object`, and shows its balloon.
- No change to placement clicks, zoom, or leave handling.

## Constraints

- Keep the fix local to the drag lifecycle in `render/world-view.ts`.
- Do not change `pickObject`, the balloon, or the economy.

## Files

- `app/src/render/world-view.ts` — `onPointerEnd` clears `dragMoved`.

## Verification

- `tsc --noEmit` clean in `syndinerd/app`.
- In the running `?demo=1` tab: a synthetic 24 px drag (pointerdown,
  two pointermoves, pointerup) followed immediately by a pointermove over
  the Town Hall shows its balloon ("building — 6 day(s) left, upkeep 5
  credits/day, houses 0/4 settlers") and the canvas carries
  `.hover-object` (`cursor: pointer`) — no extra click needed.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
