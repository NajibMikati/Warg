# List & row grammar — proposal (Phase 0 audit gate)

**Status: awaiting approval. No code written yet.**

Inspired by how Plane (AGPL-3.0) *positions and displays* rows — its spatial feel — never its code.
Zero Plane source, class names, files, or colors (no purple). Everything below is rebuilt from
scratch in warg's own semantic tokens and warm-indigo palette. Pattern learning only.

The console has two list shapes today that contradict each other:
- **Runs** — a rigid `grid-cols-[44px_…]` spreadsheet: `border-r` boxed cells, a dead 44px index
  column, a mono column-header strip, a `CaretRight` chevron, all-zero `approvals`/`undos` columns
  sitting empty. It can't reflow (`min-w-[980px]`, scrolls horizontally on anything narrow).
- **Approvals** — a softer 3-line stacked card-row (built last task), closer to the target but with
  its own ad-hoc spacing.

This proposes one **identity + properties** row grammar, one density rhythm, and a wash-as-affordance,
applied to both — so every list in the console is composed the same way.

---

## A. The row primitive

**Decision: a shared `<ListRow>` + `<ListRow.Prop>` primitive (with a `<ListView>` container), not a
documented className pattern.**

**Why a component, not a convention:**
- The wash percentages, the `min-h`/`py` rhythm, the `identity(flex-grow,truncate)` vs
  `properties(flex-shrink-0,flex-wrap)` split, and the self-reflow breakpoints are all easy to get
  subtly wrong per page — which is exactly how Runs and Approvals drifted apart. A primitive makes the
  grammar the path of least resistance and the divergence impossible.
- It **structurally forbids** the banned patterns: there is no `border-r`, no index slot, no chevron
  prop to pass. You physically can't build a boxed-cell row with it.
- Two pages now (Runs, Approvals) and obvious future ones (Activity, Rule activity, members, keys)
  amortize it immediately.

**Shape (polymorphic — anchor when `href`, button otherwise, so Runs navigates and Approvals
selects with the same rhythm):**

```tsx
<ListView>                              // container: rounded border + divide-y hairlines
  <ListRow href={...} | onClick={...} selected={bool}>
    <ListRow.Identity>                  // left zone: flex-grow, min-w-0, truncates
      <lead/>                           // Inter or mono, text-13, truncate
      <support/>                        // muted, text-12, truncate (optional)
    </ListRow.Identity>
    <ListRow.Props>                     // right zone: flex-shrink-0, flex-wrap, gap-3
      <ListRow.Prop priority="always|md|lg">…</ListRow.Prop>
      …
    </ListRow.Props>
  </ListRow>
</ListView>
```

`<ListRow.Prop>` is a flat, self-contained, self-labelling chip — `inline-flex items-center gap-1`,
borderless by default (flatness), mono only for the machine value. Status/integrity keep their
existing dot-pill / danger treatments passed in as a prop's children. No boxed cells, ever.

### Density rhythm (pick once, everywhere)

| Token | Value |
| --- | --- |
| Row min height | `min-h-11` (44px) |
| Row vertical pad | `py-3` |
| Row horizontal pad | `px-4` (aligns with the h-12 toolbar's `px-4`) |
| Text size | `text-[13px]` identity lead · `text-[12px]` support & props |
| Identity ↔ properties gap | `gap-3` |
| Within property cluster | `gap-x-3 gap-y-1.5` (wrap-safe) |
| Row separator | one bottom hairline via `divide-y divide-border` on `<ListView>` — **no per-row border, no `border-r`** |

### Wash-as-affordance (the only row affordance — no chevron, no per-row border, no enter button)

| State | Token | ~% |
| --- | --- | --- |
| Rest | transparent | 0 |
| Hover | `bg-foreground/[0.04]` | ~4% |
| Selected | `bg-accent/[0.06]` | ~6% (warm-indigo wash) |
| Keyboard focus | `focus-visible:bg-foreground/[0.06]` (no ring needed inside a list) | ~6% |

Whole row is the target (`cursor-pointer`). Transition `transition-colors duration-100 ease-out`.
`prefers-reduced-motion`: the wash is a color change, not motion — it stays (it's instant feedback,
not entrance animation); no transform, no enter animation anywhere.

---

## B. Runs recomposition (the dense-table proof)

Map the current 10-column grid onto identity + properties. **Drop the header strip entirely** —
properties are self-labelling chips ("6 steps", "$0.12", "step 6"), so a column header row is
redundant.

| Current grid cell | New role |
| --- | --- |
| `44px` index column | **DROPPED** (dead ornament) |
| `agent_id` + `grouped` tag | **Identity lead** (mono 13, truncate) + `grouped` tag inline; **support** = short run id (mono faint, truncate) |
| `status` | **Property — always** (existing dot-pill) |
| `integrity` "step 6" | **Property — always** (danger-subtle chip; best pre-attentive signal, kept) |
| `started` | **Property — md+** (relative, e.g. "3h ago"; full timestamp on hover/title) |
| `duration` | **Property — lg** |
| `actions` (count) | **Property — lg** → "6 steps" |
| `cost` | **Property — md+** (`fmtUsd`; muted when `$0`) |
| `approvals` (count) | **Property — lg, non-zero only** ("2 approvals"); blank when 0 |
| `undos` (count) | **Property — lg, non-zero only** ("1 undo"); blank when 0 |
| `CaretRight` chevron | **DROPPED** (the wash + whole-row link is the affordance) |
| `border-r` on every cell | **DROPPED** (single bottom hairline only) |

- Identity flexes and truncates; the property chips are `flex-shrink-0` and hold firm.
- Integrity chip: `intact` → a quiet verified check (or nothing, to reduce noise — **recommend a
  faint check** so "verified" is legible); `tampered` → `text-tampered` "step 6" with the shield
  icon, the one loud thing on the row.
- Row stays a `<Link>` to the run page; navigation via wash + whole-row target, no chevron.
- The footer count + Load more and the status filter pills stay as-is.

Result: no `min-w-[980px]` horizontal scroll — the row reflows (see §D).

## C. Approvals recomposition

The triage rows adopt the same grammar. Today they're a 3-line stack with bespoke spacing.

| Field | New role |
| --- | --- |
| agent + action + **trigger figure ($110)** | **Identity** — lead: `issue_refund` chip + `$110.00`; support: agent id (mono muted) |
| age ("18 days") | **Property — always** |
| trust chip ("trusted · 114 tampered") | **Property — always** |
| matched-rule summary ("amount_usd >= 45") | **Property — lg** (mono muted) |
| `×N` group count | stays on identity as a count chip |

The decide pane is unchanged structurally and stays to the right (the split-pane / drawer from last
task). The selected row uses the accent wash; selection drives the pane.

**Confirming the two flagged Approvals fixes ride along in Phase 2b** (detail there):
1. **Untangle reversibility** — kill taxonomy words (Compensable/Pivot/Idempotent) and the Reversals
   link; replace with plain dual-register consequence branched on class (reversible → "If this is
   wrong, it's fixable." / irreversible → "This can't be undone.").
2. **Dual-register the decide pane** — plain Inter leads, mono supports, on matched-rule, blast
   radius, and agent trust. (Approve=accent / Deny=red already shipped last task; reaffirmed.)

Both confirmed in scope.

## D. Responsive plan (the row reflows itself, 360→1440)

One mechanism on both pages:

```
<ListRow> = flex flex-col gap-2  →  lg:flex-row lg:items-center lg:gap-3
  Identity   = always visible, min-w-0, truncate
  Props      = flex flex-wrap gap-x-3 gap-y-1.5
```

- **≥ lg (1024+):** horizontal — identity left (flex-grow), properties right, wrapping if needed.
- **< lg:** the row stacks — identity on top, properties wrap beneath it.
- **Property priority tiers** control what survives the squeeze (via `hidden md:flex` / `hidden
  lg:flex`):
  - `always` — status + integrity (Runs); age + trust (Approvals). The decision-critical signals.
  - `md` — cost, started (Runs).
  - `lg` — duration, steps, approvals/undos (Runs); matched-rule (Approvals).
- Identity is **never** hidden. No horizontal scroll; `min-w-[980px]` is removed.

---

## What changes vs. preserved

**Changes:** new `<ListView>/<ListRow>/<ListRow.Prop>` primitive; Runs recomposed from grid → flowing
rows (index, chevron, border-r cells, header strip, all-zero columns gone); Approvals rows recomposed
to identity+properties; the 5 decide-pane dual-register/reversibility fixes; DESIGN.md gains a "List &
row grammar" section + §7 don'ts + dual-register reinforcement.

**Preserved:** Runs → run-page navigation, status filter, Load more, integrity "step N" signal;
Approvals decide semantics, split-pane/drawer, sort, group-apply, trust join, Realtime/poll; the
shared `ApprovalCard` marketing contract; one accent, no shadows, no green Approve.

## Open questions

1. **Primitive vs. pattern** — confirm a shared `<ListRow>` component (recommended) over a documented
   className convention?
2. **Runs `intact` integrity** — show a faint "verified" check on clean rows (recommended, legible),
   or render nothing and let only `tampered` rows speak?
3. **Selected-state on Runs** — Runs navigates away on click, so there's no persistent selection;
   confirm Runs uses hover/focus wash only (no selected state), Approvals uses selected wash.

On approval I'll build Phase 1 (primitive) → Phase 2 (Runs) → Phase 2b (Approvals + fixes) → Phase 3
(DESIGN.md), with a Before/After table, eslint + build green, and the confirms (no border-r/index on
Runs, whole-row wash both pages, reflow at narrow, no taxonomy words / no green Approve).
