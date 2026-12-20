# overhaul-refactor

## Goal

Apply the engineering standards in `AGENTS.md` across all code in the
SyndiNERD repository on branch `future`, including the main app and all
submodules (`app/imperfect-graphics`, `syndinerd-fetchai`, and the nested
`wasmer-agent`), without working outside `/Users/sadhbh/src/ImperfectProtocol/syndinerd`.

## Standards (from AGENTS.md)

- SOLID principles, Gang of Four patterns where they earn their place.
- One class per file; explicit named types and ownership.
- Directories organised by functional area and architectural layer:
  - Technical libraries (graphics): abstraction layers/verticals.
  - Game/app code: functional, semantic partition.
- Clean, simple code; small functions (~11 lines target), with explicit
  justification for 100–500-line functions.
- Aesthetic filter: code should be pleasant to read and look like a work of art.
- Clarify ambiguity before acting.

## Current behaviour

- Main app: large files such as `app/src/render/world-view.ts` (1210 lines),
  `pbr-materials.ts` (1153), `ground-clump.ts` (1068), `god.ts` (430),
  components (365/327/274) and Convex handlers (304/213) contain many
  long functions and mixed responsibilities.
- `app/imperfect-graphics`: ~3.3k lines with large kernel/renderer/core
  files (up to 347 lines) and types mixed in one file.
- `syndinerd-fetchai`: Python agent modules are very large (`agent.py` 1245,
  `placement.py` 926, `normalise.py` 855, `simulator.py` 592, `planner.py`
  391, `town_loop.py` 311) with multiple responsibilities per module.

## Expected result

- Code in every module is partitioned into focused files/classes with clear
  boundaries and consistent naming.
- Long procedures are decomposed into small methods/functions; unavoidable
  long definitions carry an explicit justification comment.
- Public module APIs and tests remain compatible (existing tests keep
  passing; the 7 pre-existing Python failures caused by missing `uagents`
  package are unchanged).
- Branch `future` is used in the main repo and submodules; no files outside
  the SyndiNERD directory are touched.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
