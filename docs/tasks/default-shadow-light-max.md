# default-shadow-light-max

## Goal

Change the default graphics lighting sliders to maximum strength:

- Shadow: 100% slider (0% ambient floor, i.e. `(100 - 100) / 200 = 0`).
- Light: 80% radiosity (slider max, i.e. `radiosityPower = 0.8`).

## Current behaviour

`WorldView` defaults to `shadow = 76` (12% ambient) and `lightPower = 64`
(64% radiosity). Initial React settings placeholders mirror those values, and
`MaterialResources` initializes `ambientFloor = 0.12` / `radiosityPower = 0.64`.

## Expected result

Defaults everywhere are `shadow = 100` (0% ambient) and `lightPower = 80`
(80% radiosity): `WorldView`, initial settings state in `game.tsx` and
`city-view.tsx`, and `MaterialResources` field initializers.

## Likely files

- `app/src/render/world-view.ts`
- `app/src/render/materials.ts`
- `app/src/components/game.tsx`
- `app/src/components/city-view.tsx`
