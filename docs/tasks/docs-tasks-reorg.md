# docs-tasks-reorg

## Goal

Group task documentation under `docs/tasks/` and move the task log there too.

## Current behaviour

- Task markdown files (`agent-apikey-endpoint.md` ... `graphics-pipeline-variants.md`),
  `papers-and-readme.md`, and the diagram assets `convexapp.drawio` / `convexapp.jpg`
  sit directly in `docs/`.
- `WORK.md` sits at the repository root and links each chapter to `docs/<task>.md`.
- `AGENTS.md` and `README.md` point at `WORK.md` and `docs/<task>.md`.

## Expected result

- `docs/tasks/` holds all task documents, the diagram assets, and `WORK.md`.
- `docs/` contains only `tasks/` and `papers/`.
- `docs/tasks/WORK.md` links chapters to sibling task docs (`<task>.md`), with
  prose paths updated to `docs/tasks/<task>.md`.
- `AGENTS.md` and `README.md` document the new locations and links.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
