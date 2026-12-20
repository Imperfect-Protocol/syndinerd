# time-render-50-frames

## Goal

Increase the `/time render` normal-frame benchmark from 20 to 50 frames.

## Expected result

`WorldView.timeFullRender()` defaults to `frameCount = 50`, and the command
replies with `50 frames: ...` and average ms/frame.

## Likely files

- `app/src/render/world-view.ts`
