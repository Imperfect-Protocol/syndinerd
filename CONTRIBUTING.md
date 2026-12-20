# SyndiNERD Engineering

> This file is to be read by AI coding agents and humans before contributing to this repository.

## Ethos

We are research engineers and systems architects. We try new things deliberately while keeping working systems stable. Code must be organised, clean, simple, and pleasant to read — a work of art.

## Architecture & Design

- Apply SOLID principles to every module, class, and boundary.
- Use Gang of Four patterns where they earn their place; name the pattern and avoid pattern theatre.
- One class per file, named for the concept it owns.
- Organise source directories by functional area and architectural layer:
  - Technical libraries (graphics, renderers): layers and verticals of abstraction.
  - Game and application code: functional, semantic domain partitions.
- Keep pure deterministic domain logic separate from effectful runtime, UI, and I/O.
- Preserve public module APIs and compatibility facades when refactoring.

## Code Craft

- Prefer the smallest design that solves the problem well.
- Remove duplication, hidden coupling, and unnecessary cleverness.
- Target functions of roughly 11 lines. Longer functions need a clear reason; 100–500-line functions require explicit justification.
- Apply the aesthetic filter: consistent naming, clean formatting, readable flow, no noise.
- Never leave placeholder or dead code behind.

## Requirements & Ambiguity

- Clarify vague requirements before acting, especially when multiple files or directories could match.
- Surface assumptions, options, and trade-offs early.
- Do not guess when an ambiguity could cause the wrong change.

## Documentation

- `<folder>/README.md` reflects only things inside `<folder>` — never parent, sibling, or outside folders.
- Keep READMEs easy to digest: short briefs, short code snippets under one-line titles, one concept per snippet, no long explanations.
- Detailed documentation lives in `<folder>/docs`.
- Worklog lives in `<folder>/docs/tasks/WORK.md`.
- Task detail documents live in `<folder>/docs/tasks/<task-name>.md`.
- End every `README.md` with a horizontal rule and a copyright/license line including contributors, Sadhbh Code, and Imperfect Protocol:
  ```md
  ---

  © 2026 Sadhbh Code, Imperfect Protocol, and contributors.
  ```
- Never instruct creating `.env` files in `app/README.md`; use exported environment variables.
- Convex and Nebius are required. Do not describe things as optional, mandatory, or default; describe one case.
- Use descriptive placeholders such as `<your nebius key>`, not `...`.
- `app/README.md` Setup uses concise titled blocks:
  - `Submodules` — `git submodule update --init --recursive`
  - `Environment` — `export NEBIUS_API_KEY="<your nebius key>"`, `NEBIUS_BASE_URL`, `NEBIUS_MODEL_ID="<your nebius model id>"`
  - `Convex` — `npm install`, `npx convex dev --once`
  - `Run` — `npm run dev`
  - `Wasmer` — `npm run bundle-wasmer`, `cd .next-bundle`, `wasmer run --net .`

## Task Bookkeeping

Before starting a task:

1. Choose a short kebab-case task name.
2. Append a chapter to `<folder>/docs/tasks/WORK.md`:
   - `Who`, `Started`, `Status: In progress`, `Details` link.
3. Write `<folder>/docs/tasks/<task-name>.md` with goal, current behaviour, expected result, and affected areas.

While working, keep `Status` honest (`In progress`, `Blocked`, `Done`).

When complete, set `Status: Done`, add `Completed`, and add a one-line summary. Never rewrite finished chapters.

## Convex Rules

- Files under `convex/` may only use alphanumeric characters, underscores, or periods in path components.
- Use snake_case for Convex module filenames (`agent_door.ts`, `city_queries.ts`); hyphens fail deployment with `InvalidConfig`.
- Push functions with `npx convex dev --once`.

## Verification

Keep these green before finishing:

```bash
npm run check          # typecheck + vitest + economy-check + no-autoplace-check
npm run build          # Next.js build
npm run bundle-wasmer  # .next-bundle/
```

- Python agent tests: run the relevant pytest suite inside `syndinerd-fetchai/fetch-agent`.
- Report verification results and any pre-existing failures honestly.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
