# Hover balloon: match the chat console's theme

- **Who:** Big Pickle (opencode)
- **Details:** restyle the building hover balloon in
  `app/src/app/globals.css` so it shares the chat console's glass look.

## Goal

The hover balloon that shows a building's numbers should read as part of the
same UI as the chat console: a dark, translucent panel with white (theme
`--text`) text.

## Current behaviour

`.building-balloon` carried its own palette: a near-opaque green-black
background (`rgba(12, 20, 16, 0.92)`), a strong green border
(`rgba(120, 200, 160, 0.45)`), pale mint text (`#d7efe2`), an 8px radius and
no blur. It also had a `prefers-color-scheme: light` override to a white
panel — the only light-mode surface in an otherwise always-dark app.

## Expected result

The balloon uses the shared theme tokens the console/sidebar already use:

- `background: var(--glass)` — `rgba(14, 18, 24, 0.72)`;
- `border: 1px solid var(--glass-border)` — the console's green-tinted line;
- `color: var(--text)` — the console's white text;
- `backdrop-filter: blur(14px)` — the console's frosted glass;
- 10px radius, keeping the existing padding, monospace type, `pre-line`
  layout, pointer pass-through and drop shadow.

Every number in the balloon is wrapped in `.balloon-number` and coloured
`var(--gold)` — the same emphasis the chat console gives a key figure in
`<strong>`.

The light-mode override is removed; the app is dark-only (`color-scheme:
dark`), and the chat console has no light variant either.

## Files

- `app/src/app/globals.css` — `.building-balloon` and its
  `.balloon-number` accent.
- `app/src/components/city-view.tsx` — a tiny `BalloonNumbers` renderer
  splits each line on its numerals and wraps them; the economy still
  supplies the same plain text.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
