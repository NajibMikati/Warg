# warg Console Redesign — Context & Standing Rules

The orientation doc for the console redesign. Read this first, then the four
ground-truth docs it points to. This file holds the *standing rules* that apply
to every page pass; the detail docs hold the system itself.

## The four ground-truth docs

- **`DESIGN.md`** — tokens (color/surface/text), the type scale, component rules,
  the do/don't list. The visual system.
- **`apps/web/PRIMITIVES.md`** — the ~8 core primitives and their composition grammar.
- **`apps/web/LAYOUT.md`** — the frame, the composition decision tree, and the
  per-screen blueprints (§6). How primitives become screens.
- **`apps/web/LINEAR-FORENSICS.md`** — pixel-level Linear reference and rationale.

## How we work

- **Plan first, then code.** No produce-then-iterate. One page (flow) per pass.
- **Spec describes code.** When the build settles a question, fold it back into the
  relevant doc so the docs never drift from what's shipped.
- **No screenshot/verification steps** — the owner verifies on localhost.
- **Presentation + composition only** unless explicitly told otherwise: don't change
  data, API, or domain semantics while recomposing.
- **Authored, not assembled.** Screens are thin compositions of primitives; if a
  screen needs bespoke styling, the need belongs in a primitive or the blueprint is wrong.

## STANDING RULES

### 1. Recomposing a page means its ENTIRE flow, not just the index.

The list **and every detail / deep-dive / sub-page it opens** get the full treatment
in the same pass. A recomposed list that opens an old boxed-slop detail page is **not
done**. From now on, "do page X" = X's list + X's detail/sub-pages.

> Example: "do Runs" = the Runs list **and** `/runs/[id]` (the run deep-dive) **and**
> any drawer/modal it owns — all to Linear-tier quality, composed from the primitives.

### 2. Selection is sticky (master-detail), persisted in the URL.

A selected entity stays selected across a drill-in to its detail page and the trip
back — the row keeps its selected wash and the rail keeps its content. Persist the
selection in the **list URL** (e.g. `/runs?run=<id>`), not in-memory state (a route
change wipes memory). The detail page's "back" affordance returns to that same
`?<param>=<id>` URL so the selection is restored and scrolled into view.

### 3. Integrity / status is the rationed loud signal.

Status color appears **only** on status (the `StatusGlyph`, the one break chip), never
as decoration. Don't stamp a "Verified"/"Completed" pill on every row — the glyph says
it once; a per-row pill is the "say-globals-once" violation. Red is reserved for the
one thing that's actually wrong (the integrity break).
