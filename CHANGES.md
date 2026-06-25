# Phase: Linear feel — one font, code-only mono, content on the page (Approvals + Costs)

Reference: two Linear screenshots where almost nothing has a border or a box — the activity feed is
text sitting on the background, hierarchy comes from size + color + spacing, and mono shows up only on
literal code (`vehicle_state`, a filename, a command). We were violating two rules: mono was stamped on
dollar amounts, IDs, ages, and dates (machine-value doctrine, now retired), and lists/sections/empties
were wrapped in cards, hairlines, and tinted boxes.

**One font.** Mono is now reserved for literal code only — rule expressions (`amount_usd >= 45`), raw
JSON, key/field names, the inverse preview (`charge(amount_usd=110)`), tool/function tokens
(`issue_refund`), and versioned identifiers (model strings). Everything a human reads is Inter with
`tabular-nums`:

| Token                        | Before | After |
| ---------------------------- | ------ | ----- |
| Approval amounts / ages      | mono   | Inter |
| Cost Y-axis + tooltip value  | mono   | Inter |
| Cost agent id / session id   | mono   | Inter |
| Run started date             | mono   | Inter |
| Range control (24h/7d/30d)   | mono   | Inter |
| Trust tier + tampered count  | mono   | Inter |
| Rule expression / JSON / model id / tool token | mono | mono (kept — it's code) |

**Content on the page.** Borders and boxes stripped from rows, sections, and empty states; hierarchy
is now type + color + spacing.

- Approvals rows: dropped the 2px accent left edge and the inter-row hairlines. Selection is a wash
  (`bg-accent/[0.08]`), hover is `bg-foreground/[0.04]`, rounded so the wash reads as a target.
- Trust is plain text (tier muted, tampered count red) — no bordered pill. "27 pending" is plain text,
  not a filled badge. The empty state is quiet left-aligned text, not a centered float with an icon tile.
- Decide pane (a real side panel, keeps its border): de-boxed the inputs/blast-radius wrapper and the
  reversibility callout (stakes now read through color + an icon, not a tinted card); raw JSON keeps its
  hairline because it is literally code.
- Costs: the metric strip is borderless (numbers sit on the page), and By-agent / By-model / Top-runs
  breakdowns dropped their card, boxed cells, and divider lines — quiet column labels at 2+ rows, then
  rows on the page ground with a whole-row hover wash.

DESIGN.md §3 rewritten ("Mono is for code only" + "Content sits on the page — hierarchy from type, not
boxes"), §7 Do/Don'ts updated, and the `Mono` helper + list grammar notes brought in line. Runs still
uses the older `<ListRow>` card/hairline grammar and is the next page to migrate.

---

# Fix: Approvals grouping — single group must stay open, no card box

The first grouping cut shipped a collapsible group inside a `<ListView>` card with a CSS
`grid-template-rows: 0fr/1fr` expand animation. With a single group that resolved to zero height,
so the queue rendered as a tall empty bordered box that hid all 27 rows — worse than before.

- A single group no longer collapses (collapsing the only group hides the whole queue); its rows
  are always open. Collapse is kept only when there are several groups, and now via plain
  conditional render, not the fragile `0fr/1fr` height animation.
- Dropped the `<ListView>` card. The triage list is now Linear-style: a section header on the page
  ground, then dense one-line rows directly beneath it (hairline-separated, no boxed container, no
  wasted vertical space).
- Instance rows are tiny single-line buttons (`py-2`): the dollar amount + the age, nothing else.
  Hover wash + accent left edge on select. The agent, rule, and "114 tampered" trust live once in
  the group header, never per row.
- Detail pane unchanged.

---

# Phase: Approvals de-repeat (grouping) + Costs empty states

Two fixes that both come down to "say global facts once, right-size to data" (audit S7 + S8),
built on the shipped `<ListRow>` grammar. The decide pane was already correct and is untouched.

**Approvals (S7 — repetition without differentiation):** the queue was 27 near-identical rows, each
re-stamping the same agent (clothing-support), the same rule (`amount_usd ≥ 45`), and the same
"114 tampered" trust. Only the dollar figure and age varied. Now the queue groups by
**(agent · action · matched rule)**: one **group header** states the globals once (lead
"issue_refund · clothing-support"; support "27 held · $52.00–$110.00 · caught by `amount_usd ≥ 45`";
a single danger-subtle trust chip), and each instance row is stripped to **only what varies** — the
trigger figure + age. The eye now scans a column of amounts and catches the $110 outliers instantly.
Groups collapse (header caret, fast ease-out height, reduced-motion safe); a single-instance group
renders inline on its header instead of a heavy collapsible. Sort (Oldest / Highest value) reorders
within and across groups; selecting an instance drives the decide pane exactly as before.

**Costs (S8 — right-size to data):** empty breakdowns rendered as bordered rounded boxes with
centered grey text (the boxed container the grammar bans), and the page opened on an empty 24h that
made the product look dead. Empty states are now quiet text on the page ground (label + one muted
line, no box), and the page defaults to **30d** so it opens on the range that holds the story.

One deliberate refinement of the brief: A2 listed a per-row trust dot, but A1 says trust must not
repeat per row. Since a group is keyed by agent, trust is constant within it, so a per-row dot would
re-stamp the global on all 27 rows. I kept trust in the header only (A1 wins) and left instance rows
to amount + age — the cleaner read, faithful to "say global facts once."

## Before / After

| Area | Before | After | Why |
| --- | --- | --- | --- |
| Approvals queue | 27 flat near-identical rows | grouped by agent · action · rule | the 27 shared 3 globals; grouping says them once (S7) |
| Per-row agent / rule / trust | stamped on every row | stated once in the group header | a global fact belongs once, not 27× |
| Instance row content | action chip + figure + agent + age + trust + rule | trigger figure + age only | strip to what varies; amounts become scannable |
| Group header | none | lead + count · value range · rule + trust chip | the globals, said once, with the spread |
| Group behavior | n/a | collapsible (caret, fast ease-out, reduced-motion safe); solo groups inline | occasional action animates; right-size solo (S8) |
| Decide pane | decide-with-context | unchanged | it was already correct; do not touch |
| Costs empty block | bordered rounded box + centered grey text | label + one muted line on the ground | absence is quiet text, never chrome (S8) |
| Costs default range | 24h (often empty) | 30d (holds the burst) | open on the range most likely to have data |
| Costs empty copy | "No … yet." | "No … in this range." | the absence is range-scoped, say so |

## Verification

- `pnpm --filter web build` passes; eslint clean.
- Approvals: verified in-browser — one group header ("issue_refund · clothing-support · 27 held ·
  $52.00–$110.00 · caught by `amount_usd ≥ 45`", trust chip once) over a column of amounts + ages;
  no global repeats per row; selected row keeps the accent edge; decide pane unchanged.
- Costs: defaults to 30d (leads with the Jun burst, $0.7621 total); By agent / By model still
  collapse to summary lines; empty branch renders muted text with no box.

---

# Phase: List & row spatial grammar (Plane-inspired feel, zero Plane code)

The console had two contradictory list shapes: Runs was a rigid `grid-cols-[44px_…]`
spreadsheet (boxed `border-r` cells, a dead 44px index column, a mono header strip, a
`CaretRight` chevron, empty all-zero columns, `min-w-[980px]` so it never reflowed), while
Approvals was a softer 3-line stack with its own ad-hoc spacing. Unified both onto one
**identity + properties** row grammar: a row is a flex container (flexing identity that
truncates + firm property chips that hold), the whisper **wash is the only affordance**, one
density rhythm, self-reflowing breakpoints. Spatial feel learned from Plane; zero Plane code,
class names, files, or color. (Audit gate: `ROW-GRAMMAR.md`, approved.)

## What changed

- `components/console/list.tsx` (**new**) — the shared primitive: `ListView` (flat card +
  `divide-y` hairlines), `ListRow` (polymorphic — `href` navigates, `onClick` selects; wash
  hover ~4% / selected ~6% accent + left edge; `stack` for fixed-narrow rails), `ListIdentity`
  (`flex-1 min-w-0`, truncates), `ListProps` (`shrink-0 flex-wrap`), `Prop` (self-labelling
  chip with `priority` always/md/lg visibility). A component, not a convention, so the grammar
  can't drift and boxed cells/index/chevron are structurally impossible.
- `runs/page.tsx` — recomposed from the grid into flowing rows. Identity = `agent_id` (mono)
  + a `grouped` tag + the session `intent` goal (Inter, dual register). Properties = status
  pill, the **"step N" integrity chip** (silent when clean — the quiet makes a tampered row
  pop), relative time, duration, "N steps", "N held"/"N undos" (**non-zero only**), cost. The
  index column, chevron, `border-r` cells, header strip, and `min-w-[980px]` are gone.
- `approvals/approval-card.tsx` — `ApprovalRow` now uses the grammar (identity = action + the
  trigger figure + agent; props = age, trust, rule). The decide pane gets **dual register**:
  plain Inter leads, mono supports, with reversibility taxonomy removed.
- `approvals/page.tsx` — triage rail switched to `ListView`.
- `DESIGN.md` — new **List & row grammar** subsection (§4); §7 don'ts (boxed-cell tables,
  border-r dividers, index columns, chevrons-to-enter, per-page spacing guesses, taxonomy at a
  decision, standalone green buttons); dual-register reinforced on the decision surface.

## Before / After

| Area | Before | After |
| --- | --- | --- |
| Row model | `grid-cols-[44px_…]` box-per-cell + `border-r` | one flex container: identity (flex) + properties (firm chips) |
| Index column | dead 44px `{i+1}` cell | gone |
| Column headers | mono header strip | gone (chips self-label) |
| Row affordance | `CaretRight` chevron | whole-row wash (hover ~4% / selected ~6% + left edge) |
| Empty columns | all-zero approvals/undos always shown | non-zero only; blank otherwise |
| Runs integrity (clean) | quiet verified badge | silent (only tampered "step N" speaks, in red) |
| Reflow | `min-w-[980px]`, horizontal scroll | stacks vertical below `lg`; identity always visible |
| Density | per-page guesses | one rhythm (`min-h-11`, `py-3`, `px-4`, `text-13`) |
| Reversibility copy | "Compensable · inverse charge(amount_usd=110)" | "If this is wrong, it's fixable." + mono support |
| Matched rule | filled blocked bar with `field op threshold` | "$110.00 is above your $45.00 approval limit." + mono support |
| Agent trust | "114 tampered events in the recent window" | "This agent is trusted, but 114 of its recent events failed verification." |

## Verification

- `pnpm --filter web build` passes; Runs route bundle dropped (`9.84 kB`).
- No `border-r` boxed cells or index columns remain on Runs; whole-row wash works on both pages.
- Rows reflow to stacked at narrow widths (verified in-browser at ~784px).
- No taxonomy words and no green Approve in Approvals (verified via DOM snapshot of the decide pane).

---

# Phase: Approvals — notification stack → real triage queue

Approvals is the live demo of warg's whole thesis (intercept before it reaches your tools).
It was a flat vertical stack of 27 near-identical full cards, each raw-dumping
`JSON.stringify(inputs)`, with Approve in off-system green. It gave nothing to *decide with*
— no blast radius, no inverse, no actor trust — and no triage. Rebuilt it as a triage queue
with a decide-with-context detail surface. (Audit gate: `APPROVALS-REDESIGN.md`, approved.)

Decision semantics are untouched: approve → armed one-shot retry grant; deny → blocked; the
held event is never rewritten; Realtime + 5s poll + the Slack-decided absorption all preserved.

## What changed

- `api/approvals/route.ts` — **one read-only enrichment**: each pending item now carries a
  `reversibility` object (`classification`, `inverse_action`, `inverse_preview`, `note`),
  computed by loading the account's reversibility rule map **once** (`loadRules`) and
  classifying each held action in memory (`classifyEvent` + `buildInverse` + `previewCall`).
  This lives only in the dashboard **GET** — never on the SDK/gateway/decision path — and
  changes no decision semantics. It's what lets the reviewer see "compensable · inverse
  charge(…)" vs "irreversible" before deciding.
- `approvals/approval-card.tsx` — reworked into the shared decision pieces:
  - `ApprovalRow` (new): compact triage row — age · agent · action · the trigger value · rule
    summary · trust chip. Dense, scannable, whole queue visible.
  - `ApprovalCard` (same `{item,busy,onDecide,decided}` contract — marketing showcase keeps
    working): now a **decide-with-context** surface — matched rule, **If approved** blast-radius
    key/value summary (raw JSON behind a collapsed `view raw`), **If it's wrong** reversibility/
    inverse callout (irreversible shown prominently in red), **Agent trust** (tier + tampered),
    reasoning. Optional `trust` / `groupCount` props degrade away for marketing.
  - **Approve is now `bg-accent` (indigo), not `bg-verified` green** — the one-accent fix.
- `approvals/page.tsx` — rebuilt as the triage shell: list rail + detail pane (inline
  ≥1024px via `lg:grid-cols-[340px_1fr]`, dim-backdrop drawer below), **sort** (oldest /
  highest-value), **group-identical** (same agent+action+inputs collapse to one `×N` row;
  one decision applies to the whole group), agent filter kept, trust joined once from
  `/api/governance/trust`. Right-sized: 0 = calm empty; 1 = single detail, no queue chrome;
  many = full triage. `prefers-reduced-motion` respected (no row-select animation; drawer is
  `motion-reduce:transition-none`).
- `DESIGN.md` — added the **action-color spec** (§2: Approve=accent, Deny=blocked/tampered red,
  no ad-hoc greens; green is a verdict, not a button) and the **decision-surface** note
  (§4: show blast radius + inverse + actor trust, never just the trigger; raw collapses).

## New API field (read-only, off the agent path)

`approvals[].reversibility = { classification, inverse_action, inverse_preview, note }` on
`GET /api/approvals`. Sourced from the existing reversibility rule map; one extra small read
per GET; present only on the dashboard read path. No write path, gateway, or decision logic
touches it. Trust context is **not** a new field — it's joined client-side from the existing
`/api/governance/trust` (kept off the 5s poll because it runs `verifyChain`).

## Verified

- `web test` 151 passed; `web build` passed; lints clean.
- Live against the console account (27 pending, agent `clothing-support`): rows render
  "18 days · clothing-support · issue_refund · $110.00 · amount_usd >= 45 · trusted · 114
  tampered"; detail shows blast radius (`reason / order_id / amount_usd`), "Compensable ·
  inverse charge(amount_usd=110) · Re-charge the customer to reverse the refund.", trust
  "114 tampered", reasoning; Approve renders indigo.

## Before / After

| Area | Before | After |
| --- | --- | --- |
| Layout | flat vertical stack of 27 full cards | triage list rail + decide-with-context detail (pane ≥1024px / drawer below) |
| Inputs | raw `JSON.stringify(inputs)` in every card | readable key/value summary; raw behind collapsed `view raw` |
| Decide-with | matched rule only | rule + blast radius + inverse/irreversibility + agent trust + reasoning |
| Inverse / stakes | not shown | "Compensable · inverse charge(…)" / prominent "Irreversible" callout |
| Agent trust | not shown | tier chip + "N tampered in recent window" (recent-window caveat stated) |
| Triage | none | sort (oldest / highest-value) + group-identical (`×N`, one decision applies to group) |
| Approve button | `bg-verified` green (off-system) | `bg-accent` indigo (one-accent) |
| Deny button | red-on-hover outline | unchanged (already the sanctioned destructive treatment) |
| Empty / single | heavy card chrome even for one | 0 = calm empty; 1 = single detail, no queue chrome; many = full triage |
| `/api/approvals` GET | rule only per item | `+ reversibility` per item (read-only, off agent path) |
| Trust source | — | joined client-side from existing `/api/governance/trust` (no new field) |
| Shared card contract | `ApprovalCard{item,busy,onDecide,decided}` | same signature; enrichment optional → marketing showcase unchanged |
| DESIGN.md §2 | — | + action-color spec (Approve=accent, Deny=red, no ad-hoc greens) |
| DESIGN.md §4 | — | + decision-surface note (blast radius + inverse + trust; raw collapses) |

---

# Phase: Real time-range control on Costs (24h / 7d / 30d)

The Costs page showed "spend over time" with no range control: the API scanned the
most-recent 5000 events and the chart bucketed whatever window they happened to span,
so the date subline ("Jun 8, 01:09–01:22") was just the min/max of demo data, not a
selected range. Made the range real, end to end — the control now drives server-side
`from`/`to` filtering and the series is bucketed at a granularity coupled to the range.

## What changed

- `api/costs/route.ts` — accepts `range` ("24h" | "7d" | "30d", default/unknown → "24h").
  Computes an aligned `[from, to]` window and queries `getStore().query({ from, to, limit })`
  (the store applies `.gte/.lte`); a defensive clamp keeps aggregates correct even if a
  backend ignores the bounds. Range and bucket granularity are **coupled and derived**
  (24h→hourly/24pts, 7d→6-hour/28pts, 30d→daily/30pts). Returns a **zero-filled**
  `series: { t, costUsd, calls }[]` plus `range`, `from`, `to`, `bucketMs`. Totals/agents/
  models/runs are computed over the same windowed events. Dropped the old adaptive
  `buildSeries`/`SERIES_UNITS` and the `granularity`/`spanMs` fields.
- `costs/page.tsx` — `range` state (default "24h"); refetch `?range=${range}` on change and
  keep the 10s poll. The segmented control is always shown (no more "omit when one range
  fits"): one hairline track, `gap-px` dividers, JBM 11.5px, selected `bg-card`+`text-foreground`,
  unselected `text-muted` hover `text-foreground`, press = `transition-transform 120ms` +
  `motion-safe:active:scale-[0.98]` only. The window subline now derives from the range as
  human Inter prose ("Last 24 hours · Jun 25" / "Last 7 days" / "Last 30 days") under the
  label. Chart plots the server `series` directly (no client rebucket); axis format is derived
  from `bucketMs` (≤1h → HH:mm, <24h → weekday, else "Jun 8"). Empty range renders the flat
  zero-filled $0 axis + "No attributable spend in this range."
- `components/console/chart.tsx` — X-axis (time) ticks are now Inter (`var(--font-sans)`);
  Y-axis (money) stays mono. Tooltip time label switched from mono-uppercase to Inter.
- `DESIGN.md` §3 / §7 / §8 — codified the time-range + bucketing pattern (below).

## Verified (chart re-buckets on switch — same console account)

| Range | Buckets | Axis labels | Render |
| --- | --- | --- | --- |
| 24h | 24 × 1h | `17:00 … 13:00` (HH:mm) | flat $0 + "No attributable spend in this range." (data is older) |
| 7d | 28 × 6h | weekday (`Mon`) | flat $0 + empty line (data is older) |
| 30d | 30 × 1d | `May 28 … Jun 25` | $0.7621 spike at Jun 8; strip + breakdowns populate |

API confirms real filtering: `range=24h` → `bucketMs 3600000, 24 pts`; `7d` →
`21600000, 28 pts`; `30d` → `86400000, 30 pts, 337 calls, $0.7621`. eslint (no repo
config — interactive setup prompt, same as prior phases) n/a; `web test` 151 passed;
`web build` passed.

## Before / After

| Area | Before | After |
| --- | --- | --- |
| `/api/costs` window | most-recent 5000 events (no time bound) | time-windowed `[from,to]` from `range`, limit kept as safety cap |
| `/api/costs` bucketing | adaptive width from observed span (~12–40 pts) | coupled to range: 24h→hourly, 7d→6h, 30d→daily |
| `/api/costs` series | sparse, span-derived, could be empty | zero-filled across full window (stable axis, no NaN) |
| `/api/costs` payload | `+granularity, spanMs` | `+range, from, to, bucketMs` (granularity/spanMs removed) |
| Range control | omitted unless data spanned >1h (1h/24h/7d) | always shown, real 24h/7d/30d, server-filtered |
| Control treatment | `p-0.5` track, `ui-press` (scale .97 + colors) | `gap-px` track, transform-only `120ms` + `motion-safe:active:scale-[0.98]` |
| Window subline | client min/max of demo data ("Jun 8, 01:09–01:22") | derived prose ("Last 24 hours · Jun 25", "Last 7 days", "Last 30 days") |
| Chart data | client-side rebucket/filter of raw series | server `series` plotted directly |
| Chart X axis | mono ticks, span-derived format | Inter ticks, `bucketMs`-derived format |
| Chart tooltip time | `font-mono uppercase tracking` | Inter, sentence case |
| Empty range | "Not enough time spread to chart a trend yet." | flat $0 axis + "No attributable spend in this range." |
| DESIGN.md §3 | — | + "window summaries & axis time labels are Inter, not mono" |
| DESIGN.md §7 | — | + ❌ "don't show a time-range option the backend can't filter" |
| DESIGN.md §8 | — | + "Time ranges & bucketing" subsection (coupled, zero-filled, real filtering) |

---

# Phase: Kill the all-caps "stamp" section labels; codify the rule

The most AI-slop pattern in the console was the section header: ALL-CAPS,
letter-spaced labels on a filled grey bar ("SPEND OVER TIME", "BY AGENT"). Fixed
at the root so every page inherits it, de-mono'd human-readable dates, and wrote
both rules into DESIGN.md as contract.

## What changed

- `components/ui/typography.tsx` — `SectionLabel` rewritten: sentence-case
  (caller passes "Spend over time", not caps), `text-[13px]`, `font-normal`,
  `text-secondary`, no letter-spacing, no background, no bar. Same name/API, so
  the change cascades to every caller (costs, console home, agent detail, rule
  drawer) at once.
- `costs/cost-table.tsx` — `SectionHeader` is now a plain label on the page
  ground (no `bg-surface` bar). `CostTable` restructured: label sits ABOVE a
  single bordered table (one level of containment, no filled header strip). This
  also flows to the marketing product showcase that reuses it.
- `costs/page.tsx` — the spend window ("Jun 8, 01:09–01:22") is now Inter
  (`text-faint`, 12px), not mono — it is prose, not a machine value. Runs title
  dropped the count ("Top runs by cost").
- `console/page.tsx` (4) + `agents/[agentId]/agent-detail.tsx` (4) — removed the
  `bg-surface` fill from every section header bar; labels are now quiet text with
  a hairline, no grey stamp.
- `DESIGN.md` §3 + §7 — two rules codified (below), and the stale lines that said
  "mono for timestamps" and "UPPERCASE section labels" were corrected.

Out of scope (flagged for a follow-up): hand-rolled `<h2 uppercase tracking>`
headings that don't use `SectionLabel` (evidence-panel, runs, reversibility,
tiers, integrity) and the sidebar nav group eyebrows — the new DESIGN.md rule now
makes them non-compliant, but they're outside this task's `SectionLabel` steps.

## Before / After

| Area | Before | After |
| --- | --- | --- |
| `SectionLabel` primitive | `text-[11px] font-medium uppercase tracking-[0.05em] text-muted` | `text-[13px] font-normal text-secondary` (sentence-case, no tracking, no bar) |
| cost-table `SectionHeader` | label on a filled `bg-surface` bar with `border-b` | plain label on page ground, no bar |
| cost-table `CostTable` | header bar inside the bordered card (frame + bar) | label above + one bordered table beneath |
| costs/page chart label | "SPEND OVER TIME" (caps via primitive) | "Spend over time" (quiet) |
| costs/page window subline | `font-mono text-[11px]` "Jun 8, 01:09–01:22" | `text-faint text-[12px]` Inter (prose) |
| costs/page runs title | "Top 20 by cost" | "Top runs by cost" (count dropped) |
| console/page "Recent activity" | filled grey bar header | hairline header, no fill |
| console/page "Activity" | filled grey bar header | hairline header, no fill |
| console/page "By action" | filled grey bar header | hairline header, no fill |
| console/page "By outcome" | filled grey bar header | hairline header, no fill |
| agent-detail "Rules affecting this agent" | filled grey bar header | hairline header, no fill |
| agent-detail "Trust tier" | filled grey bar header | hairline header, no fill |
| agent-detail "Recent runs" | filled grey bar header | hairline header, no fill |
| agent-detail "Recent activity" | filled grey bar header | hairline header, no fill |
| rule-drawer "When"/"Then"/"On evaluation error" | caps via primitive | quiet sentence-case (root fix) |
| agent-detail/console/cost-table callers | already sentence-case strings | render sentence-case (caps was the primitive) |
| DESIGN.md §3 mono bullet | "mono for ... timestamps, counts" | "machine values only; prose is Inter" |
| DESIGN.md §3 scale table | "label · UPPERCASE section labels" | "section · sentence-case, quiet" |
| DESIGN.md §3 | — | + "Section labels — quiet, never stamped" |
| DESIGN.md §3 | — | + "Mono is for machine values only" |
| DESIGN.md §7 | — | + 2 do's / 2 don'ts on labels + mono |

---

# Phase: Console Costs page to A+ (resolve, consolidate, Stripe-grade)

A focused pass to take the Costs page from "good redesign" to resolved. The big
move: consolidate back onto the SHARED `cost-table.tsx` (extend, don't fork) and
delete the parallel `console/primitives.tsx` so the console and marketing product
page render the same components again. The chart stays (a costs page wants a viz)
but is now borderless and styled harder to tokens.

## What changed

- `cost-table.tsx` (shared, extended — not forked):
  - `SectionHeader`: one section-label treatment (eyebrow on `bg-surface` + a
    single hairline) now used by every block, chart included. No more mix of
    filled caps-bars and plain labels.
  - `collapseSingle`: a one-row breakdown renders a compact summary line
    (label · calls · tokens · cost) with no column-header chrome. Header chrome is
    earned at 2+ rows.
  - Column-header row is no longer a second filled `bg-surface` bar; rows accept
    two-line labels (`min-h` instead of fixed `h-10`).
- `costs/page.tsx`:
  - Removed the orphaned floating "per minute". Added a real range control
    `[1h · 24h · 7d]` in the toolbar cluster with the refresh button; it sets the
    chart window + the derived subline. Auto-omitted when the data fits one range
    (today's case), shown when spend spans wider.
  - Deleted the naked count badges. "Top runs" folds the cap into its title
    ("Top 20 by cost") only because the list is actually capped at 20.
  - Chart breathes directly on the page (no card frame); only tables get hairline
    containment. Total cost stays the hero (leftmost, nothing larger).
  - Tightened vertical rhythm to `gap-5`; removed dead space under the chart.
- `components/console/chart.tsx`: area fill to accent at 0.06 alpha (flat, no
  gradient), axis labels to 11px mono. Already monotone, no dots, no animation,
  minimal hairline tooltip.
- Deleted `components/console/primitives.tsx` (Panel/Metric/Glyph/MeterBar/
  Breakdown) — its behavior is now the shared `cost-table.tsx`.

## Before / After

| Before | After | Why |
| --- | --- | --- |
| Floating "per minute" label on the chart (looks like a dead toggle) | Real `[1h · 24h · 7d]` range control in the toolbar; window derives from it; auto-omitted when only one range exists | Never show a control that controls nothing |
| Naked count badges "1" / "20" in headers | No count on the few-row breakdowns; "Top 20 by cost" folded into the title only because it's capped | A count is shown only when it adds information |
| Chart wrapped in its own bordered card (frame inside a frame) | Borderless chart breathing on the page; only tables get containment | One level of containment (Linear/Stripe) |
| Area fill gradient 0.16 → 0 | Flat accent at 0.06 alpha | Restrained, on-token, not a dashboard gradient |
| `By agent` / `By model` rendered as full tables for one row | `collapseSingle` summary line, no header chrome | Right-size to the data |
| Two stacked `bg-surface` bars per table (title + column header) | One eyebrow header bar; column header is unfilled | Remove heavy filled caps-bars |
| Mixed header styles (plain chart label vs filled table bars) | One `SectionHeader` treatment everywhere | Pick one system |
| Parallel `primitives.tsx` forked from `cost-table.tsx` | Consolidated on the shared component | Extend, don't fork; console + marketing stay in sync |
| `gap-6` between blocks | `gap-5`, no dead space under the chart | Dense-calm, not calm-sparse |
| Custom `active:scale` on the range buttons | Existing `.ui-press` utility | Reduced-motion handled centrally; one curve |

---

# Phase: Console Costs page redesign — the flagship data pattern

Rebuilt the console Costs page to Linear-level craft and extracted the reusable
primitives every other console data page will inherit. Money is the story, so the
page is built around it: a hero total, a restrained static cost-over-time chart,
right-sized breakdowns, and a scannable runs list. Still and flat — depth from
surface tokens + hairlines, never shadows; functional motion only; one accent.

## What changed

- `apps/web/app/api/costs/route.ts`: added an adaptive cost-over-time `series`
  (plus `from` / `to` / `granularity` / `spanMs`). We don't store a time column,
  so priced events are bucketed at read time; bucket width is chosen from the
  observed span (per-minute → weekly) to yield ~12-40 points, empty buckets
  filled with 0. Honest about gaps: <2 buckets renders a placeholder, not a fake
  flat line.
- `apps/web/components/console/chart.tsx` (new, reusable): `<TrendChart>` — a
  Recharts area/line styled DOWN to warg tokens (colors resolved from CSS vars,
  theme-aware; hairline horizontal grid only; mono faint ticks; a custom minimal
  tooltip; **no animation**). The bar variant lands when a page needs it.
- `apps/web/components/console/primitives.tsx` (new, reusable): `Panel` /
  `PanelHeader` (surface-token figure-ground, light label headers not filled
  caps-bars), `Metric` (hero vs supporting emphasis), `Glyph` (monogram row
  anchor), `MeterBar` (relative magnitude), and `Breakdown` — the "right-size to
  the data" pattern that collapses to compact summary rows for one/few entries
  and only becomes a table when there are enough rows to earn header chrome.
- `apps/web/app/console/monitor/costs/page.tsx`: recomposed into three
  differentiated regions — spend overview (hero total + supporting stats +
  chart + self-explaining helper), by-agent / by-model breakdowns (collapse to
  stats since Loom & Co is single-agent/single-model today), and the top-runs
  scannable list (glyph-anchored rows, magnitude meter, emphasized decimal-
  aligned cost column).
- `apps/web` deps: added `recharts`.

Not touched: `cost-table.tsx` (still used by the marketing product showcase) and
every other page. The marketing Costs showcase now lags the real console; a
follow-up can re-sync it.

## Before / After (design decisions)

| Before | After | Why |
| --- | --- | --- |
| Single white metric strip floating on near-white (reads as a shadowed slab) | Surface-token figure-ground: base page, raised `bg-card` panels, inset chart well, hairlines | Depth without shadows (console-flat); kills the "floating card" read |
| `By agent` / `By model` = full tables-with-headers for ONE row | One/few rows collapse to a compact summary row; table only with enough rows | A one-row table is header chrome with nothing to scan; right-size to the data |
| Cost rendered identical grey mono to tokens/calls | Hero total + weighted, decimal-aligned cost column + magnitude meter | Money is the point of the page; emphasis encodes meaning |
| Three identical grey rectangles stacked | Primary overview+chart / secondary breakdowns / tertiary runs list, distinct surfaces | Hierarchy + rhythm replaces monotony |
| No sense of spend trend | Restrained static cost-over-time area chart (adaptive buckets, real data) | Answers "where is spend trending" at a glance |
| Heavy filled `bg-surface` caps-bar section headers | Light uppercase labels on a hairline | Quieter chrome, Linear-restrained |
| Recharts default look would scream "template" | Tokens-only colors, hairline grid, mono ticks, custom tooltip, no animation | Custom restrained look; a default Recharts demo is a fail |
| `transition-colors duration-150` literals on controls | `.ui-tap` token class (140ms, `--ease-out`) | Reference tokens not literals; one curve |
| Row index / no anchor | `Glyph` monogram anchors each run row | Read the row by shape before text |
| Chart animating on every 10s poll | `isAnimationActive={false}` everywhere | Emil's frequency rule: never animate a constantly-refreshing data view |

Motion review (review-animations): the page has no enter/scroll/Rive motion; the
only movement is `.ui-tap` color feedback (gated, color-only under reduced motion)
and the chart's instant hover crosshair/active dot. Clean.

---

# Phase: Connector brand logos in the docs sidebar

Connector pages now show their real brand logo in the left nav (Stripe, GitHub,
Shopify, Postgres, Slack, Gmail, Google Sheets), rendered as warg's small white
app-icon tile so a near-black mark like GitHub stays visible in dark mode. The
logo appears in the nav only, never on the page body.

## What changed

- `apps/docs`: added `@icons-pack/react-simple-icons` (same pack the marketing
  ConnectorLogo uses), pinned to `^13`.
- `apps/docs/components/connector-icons.tsx`: a slug -> tiled brand mark registry
  (Simple Icons marks, plus Slack's official multi-color SVG since Simple Icons
  drops it). Exposes `connectorIcon(name)`.
- `apps/docs/lib/source.ts`: the Fumadocs `loader` now resolves icons via
  `connectorIcon` (replacing the unused lucide-icons plugin; nothing else in the
  docs declared an icon).
- Each `content/docs/connectors/*.mdx` gained an `icon:` frontmatter slug.

The page template renders only the title, so the mark stays out of the article.

---

# Phase: Docs "Copy page" actions + density refinement (Composio parity)

Added the one thing the docs were missing versus Composio: the per-page "Copy
page" dropdown (copy as Markdown, view raw Markdown, open in ChatGPT, open in
Claude), wired to a real per-page `.md` endpoint. Then tightened the page header
density so body text sits closer to the description, matching Composio's docs.

## Copy page

- `apps/docs/lib/get-llm-text.ts`: renders a docs page to clean Markdown
  (`getText('processed')` + an MDX/JSX stripper for Callout, Card/Cards, Tabs/Tab,
  Steps/Step, Accordion, and the landing-only components), prefixed with an H1.
  Mirrors Composio's `getLLMText` on the same Fumadocs 16 stack.
- `apps/docs/app/llms.mdx/[[...slug]]/route.ts`: serves that Markdown for one page.
- `apps/docs/next.config.mjs`: `/:path*.md` rewrite (basePath-aware) so every page
  is reachable as `/docs/<path>.md`, which the actions fetch.
- `apps/docs/components/page-actions.tsx`: warg-styled dropdown (rounded hairline
  control, indigo focus ring, Phosphor icons, monochrome ChatGPT + Claude marks).
  Copy fetches `<path>.md` to the clipboard; the other three deep-link out. Closes
  on outside-click/Escape.
- `apps/docs/app/(home)/(docs)/[[...slug]]/page.tsx`: mounts `<PageActions>` right
  after `<DocsTitle>` (overlap-title placement, exactly where Composio puts it).

## Density

- `DocsDescription` switched from the default `text-lg mb-8` lede to `text-base
  mb-6`, so the description reads like documentation (not a marketing subhead) and
  the first paragraph sits closer to it.

## Local dev

- `apps/docs/.npmrc` + `package.json` (`pnpm.onlyBuiltDependencies`): stop pnpm's
  pre-run dep check from failing `pnpm dev` on the esbuild/sharp ignored-build gate.

Verified live (`localhost:3066/docs/gateway`): the `.md` endpoint returns clean
markdown (200), the button sits beside the title, and the menu shows all four
actions with the correct marks.

---

# Phase: Product-page proportions (no more wide-and-short showcases)

Applied a standing design rule to the marketing product pages: console-table
showcases should read as contained, taller rectangles, not thin full-width strips.
Reviewed motion against the `skills-main` standards (Emil Kowalski) and left it
as-is, the showcases already animate transform/opacity only, with custom curves,
viewport-gated loops, and reduced-motion handling, so the strongest move was not
to add gratuitous motion.

## What changed

- `components/marketing/product/sections.tsx`: `FeatureBand` now caps its visual at
  a contained `visualMaxWidth` (default `960px`) and centers it, so a few-row table
  no longer stretches edge to edge. The heading still spans the column. `ProductHero`
  wide preview narrowed `1120px → 1040px`.
- `showcase-agents.tsx`: 5 → 8 agent rows (plus a matching per-row verify clock), so
  the table stands as a ~2.2:1 rectangle instead of a strip.
- `showcase-runs.tsx`: 5 → 8 runs (plus matching clock).
- `showcase-rule-activity.tsx`: 6 → 7 visible rows.
- `app/product/monitor/page.tsx`: the Costs band keeps full width
  (`visualMaxWidth="100%"`) since its multi-table layout is already tall and needs
  the room.

Integrity and Reversibility pages were already correct (narrow heroes + two-column
`FeatureRow` visuals), so they were left untouched. Verified on desktop: Runs,
Agents, Costs, and Rule activity render as contained rectangles with no column
clipping or horizontal scroll.

---

# Phase: Docs brand alignment (marketing bg + warg icon set) + content depth

Three corrections on the docs (`apps/docs`): the page now uses the marketing/console
background instead of a warm off-white, the icon set is warg's own Phosphor set
(same as `apps/web`) instead of Lucide, and the highest-traffic pages were expanded
with concrete request/response examples, field references, and edge cases. Any
motion continues to follow the `review-animations` standards (transform/opacity,
custom ease-out, reduced-motion safe); no new animations were added in this pass.

## Background

- `apps/docs/app/global.css` light tokens switched from warm off-white (`#fcfbf9`,
  `#f1f0ec`, `#e7e5df`) to the marketing cool palette mirrored from
  `apps/web/app/globals.css`: `--color-fd-background: #fcfcfd`, muted `#f0f1f3`,
  border `#e8e9ec`, and `--warg-sidebar: #fcfcfd` so the sidebar stays seamless.
  Dark tokens already matched `#0c0d0f` and were left as-is.

## Icons

- Installed `@phosphor-icons/react` in `apps/docs` (pinned to `apps/web`'s `^2.1.10`).
- `mdx-components.tsx`, `components/docs-landing.tsx`, and
  `components/scenes/console-scene.tsx` now import from
  `@phosphor-icons/react/dist/ssr` (RSC-safe entry; the regular entry's
  `createContext` breaks in server components), aliased to the names the MDX and
  TSX already use so no content/JSX changed. Fumadocs Cards force icons to 16px
  (`[&_svg]:size-4`), so MDX card icons size automatically.

## Content depth

- `gateway.mdx`: full worked OpenAI/Anthropic/curl example, identity-header table,
  blocked (403) and held (202) response bodies, streaming, tool-call governance,
  expanded failure behavior.
- `events-and-the-ledger.mdx`: complete field reference table, a full example event,
  the `HASHABLE_EVENT_KEYS` order and how the SHA-256 is computed, common metadata keys.
- `api-reference.mdx`: worked request/response examples for read/append/verify
  events, create policy, decide approval, and compensate one event.
- `sdk.mdx`: `track()` options table, wait-for-approval-from-code, concrete OpenAI
  adapter example.
- `policies.mdx`: compound `all` conditions and a worked first-match-wins pipeline.
- `providers/openai.mdx` + `anthropic.mdx`: streaming examples, recorded-event
  samples, identity headers.
- `quickstart.mdx`: troubleshooting table.

---

# Phase: Rive-ready docs hero + console-accurate animated fallback

Stood up the Rive runtime integration for the docs hero per the "Rive from zero"
brief, then upgraded the console scene's look and motion toward the real console.
No `.riv` asset exists yet, so the deliverable is the runtime shell plus a premium
fallback that ships today; dropping a `.riv` at the path lights up Rive with no
scene changes.

## Added

| File | Purpose |
| --- | --- |
| `apps/docs/components/rive-canvas.tsx` | Isolated `useRive` canvas, dynamically imported so the ~78KB WASM is its own chunk. Drives the `inView` / `hover` input convention, `Fit.Layout`, null-checked inputs, `rive.cleanup()` on unmount. |
| `apps/docs/components/rive-scene.tsx` | Reusable `<RiveScene>`: lazy + SSR-safe (`next/dynamic`, `ssr:false`), explicit-size box (fallback defines size, canvas overlays — never 0x0), `IntersectionObserver → active` (once), hover wiring, `prefers-reduced-motion` static, REQUIRED fallback shown until/unless Rive loads. `src` omitted ⇒ fallback only, no WASM, no fetch. |
| `apps/docs/components/scenes/console-scene.tsx` | The docs-hero console scene + its upgraded fallback. `CONSOLE_RIVE_SRC` is the single switch to enable a future `.riv`. |

## Console fallback — closer to the real console

| Detail | Before | After |
| --- | --- | --- |
| Columns | time · agent · action · status | `#` index · time · `agent · action` · cost · status (mirrors `apps/web/app/console/events-table.tsx`) |
| Entrance | runs on mount | gated to viewport entry (`.wc-stream` on `inView`), ~80ms stagger |
| Motion idea | rows stream in | one coherent idea — "warg captures live": rows stream in, a single indigo capture-scan sweeps the feed once on enter, live dot pulses, reversal receipt caret blinks |
| Hover | none on the panel | 2px lift + indigo hairline + soft indigo shadow (gated to fine pointers) |
| Reduced motion | static rows | static composed frame, scan/stream/hover all disabled |

Motion follows the `skills-main` standards: transform + opacity only, custom
`cubic-bezier(0.23, 1, 0.32, 1)` ease-out, `will-change: transform`, CSS off the
main thread, durations restrained.

## Modified

| File | Reason |
| --- | --- |
| `apps/docs/components/docs-landing.tsx` | Hero now renders `<DocsConsole />`; shares the `Badge` primitive from the console scene. |
| `apps/docs/app/global.css` | Added `--wc-*` console tokens (mirroring the real palette) and the gated stream / capture-scan / panel-hover motion, all reduced-motion safe. |
| `apps/docs/package.json` | Added `@rive-app/react-canvas` (React 19 supported since 4.17.10). |

## Notes

- Build green (43 static pages). Existing web/core suites untouched (only
  `apps/docs` changed).
- The `warg-docs` Vercel project is CLI-deployed, not git-triggered, so it is
  shipped with `cd apps/docs && vercel --prod`.

---

# Phase: Docs shell — port Composio's chrome decisions (global.css → warg tokens)

Audited our docs shell line-by-line against the Composio reference's `app/global.css`,
`lib/layout.shared.tsx`, and the nested `HomeLayout`/`DocsLayout` config, then ported the
structural decisions to warg's Fumadocs 14 stack. The reference runs Fumadocs 16 (which has
`searchToggle.components` and a full-width navbar by default); 14 has neither, so the
search bar is the framework's built-in `LargeSearchToggle` and the navbar still needs the
flatten override — everything else is now a faithful token-for-token port.

## Matched to Composio

| Detail | Composio | Now |
| --- | --- | --- |
| Sidebar surface | seamless — same bg as the page, no right border | bg = `--background`, border removed (was a distinct inset panel + hairline) |
| Sidebar row hover | neutral 5% wash (rgba black/white) | `rgb(var(--foreground) / 0.05)`, one rule for both themes |
| Mobile sidebar | page background | bg = `--background` |
| Heading weight | `font-weight: 500` (medium) | 500 (was 600) |
| Nav rhythm | `#nd-nav { gap: 2rem }`, links `gap: 0.25rem` | 2rem / 0.25rem |
| Page padding | `1.5rem`, `2rem` ≥768px | responsive padding added |
| Search control | visible 36px bar with ⌘K, 36px icon/theme controls | `[data-search-full]` sized to 36px + border + accent focus ring; `[data-search]` / `[data-theme-toggle]` squared to 36px |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/docs/docs-theme.css` | Ported Composio's `global.css` shell sections (sidebar, header, page, search) to warg tokens; seamless sidebar, neutral hover, medium headings, 2rem nav rhythm, sized search bar. Kept the Fumadocs-14 navbar flatten (the reference's 16 navbar is full-width by default). |

---

# Phase: Docs landing components — calm, product-forward, the Composio way

The docs-home components were animating in the "look at me" way (scroll-triggered
fly-ins, accent borders moving on hover), which read as generated, not crafted.
Composio's docs-home does the opposite: every card holds a small, dense, mostly
static snapshot of the real product with at most one quiet live dot, eyebrows are
muted mono labels, headings are medium weight, and hover is a 1px neutral lift with
a soft shadow. Rebuilt warg's components to that standard.

## Modified

| File | Reason |
| --- | --- |
| `apps/web/components/docs/landing.tsx` | Full rewrite to Composio's calm pattern. Eyebrow is now muted mono uppercase (not accent). The capability bento's four cards each carry a static mini product panel (ledger append, action held, policy approved, action reversed) with one quiet live dot, instead of scroll-choreographed demos. Hover is a neutral 1px lift + soft shadow everywhere (no moving accent border). The hero Monitor feed holds still with a single live dot rather than replaying. Entry cards, MoreLinks, and quickstart panel retuned to the same medium-weight, trailing-arrow, dense rhythm. |
| `apps/web/app/docs/docs-theme.css` | Prose headings set to medium weight (600) so titles read calmer, matching Composio's lighter headings. |
| `apps/web/app/docs/integrations/[slug]/page.tsx` | Added a Lovable-style "App connectors" breadcrumb above each connector title. |
| `session-the-undo-that-runs-once.md` | Rewritten as a plain engineering writeup: what existed, what we changed, how, and how it was verified. No "proud" framing or meta-notes. |

---

# Phase: Docs shell fixes — restore the sidebar, flatten the navbar (Composio decisions)

The nested HomeLayout + DocsLayout shell was rendering with no visible sidebar and
a skinny floating navbar on desktop. Both are Fumadocs 14 defaults that Composio's
docs override; ported those overrides to warg tokens.

## Fixed

| Area | Cause | Fix |
| --- | --- | --- |
| No sidebar on desktop | Two issues: in the nested HomeLayout/DocsLayout, Fumadocs never computes the sidebar height (it collapses to zero), and an unconditional `#nd-sidebar > div:first-child { display:none }` could eat the page tree itself. | Pin the rail with `#nd-sidebar { position:sticky; top:3.5rem; height:calc(100dvh - 3.5rem) }` plus `#nd-home-layout { --fd-layout-width:100% }` (Composio's exact decision), give it a distinct surface + right hairline, and only hide the header when it does NOT contain the scroll viewport. |
| Redundant "..." links menu in the sidebar | `links[]` passed to `DocsLayout` collapsed into a `MoreHorizontal` menu in the sidebar header. | Stopped passing `links` to `DocsLayout` (the top `HomeLayout` already carries the nav); set `nav={{ title:null }}` and `disableThemeSwitch` so the sidebar header and a duplicate theme toggle drop out, matching Composio's `DocsLayout` config. |
| Skinny navbar on desktop | Fumadocs 14's HomeLayout navbar becomes a floating, rounded, max-width pill (`lg:rounded-2xl`, `lg:w-[calc(100%-1rem)]`, `lg:h-12`, `lg:mt-2`) on large screens. | Flattened `#nd-nav` to a full-width, square, hairline-bottom bar with a fixed 3.5rem row at every width. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/docs/docs-theme.css` | Added the nested-layout sidebar pin (sticky/height/surface/border), the guarded header hide, and the full-width flat navbar overrides. |
| `apps/web/app/docs/layout.tsx` | `DocsLayout` no longer receives `links`; `nav={{ title:null, url:"/" }}` and `disableThemeSwitch` so the sidebar header and duplicate theme toggle are gone. |
| `session-the-undo-that-runs-once.md` | Reframed so it reads as a session log, with no meta note about being captured after the fact. |

---

# Phase: Docs chrome on Fumadocs' real shell (Composio shell decisions)

Replaced the hand-rolled docs header with Fumadocs' real chrome, the same nesting
Composio's docs use (HomeLayout top navbar wrapping a DocsLayout sidebar), and
adopted their shell decisions in warg's tokens/content: a full-height top navbar
with section tabs + search + Ask AI + theme + console CTA, a dense
non-collapsible sidebar with no tabs/footer, no prev/next, and no GitHub link.
The reference (a different stack: Fumadocs 16 / Next 16 / React 19 / Tailwind 4)
can't compile here, so the decisions were ported to our Fumadocs 14 / Next 14 /
React 18 stack with warg-original components.

## Created

| File | Reason |
| --- | --- |
| `apps/web/components/docs/nav-extras.tsx` | warg `AskAI` nav control (custom Fumadocs link item): opens the search dialog and binds Cmd/Ctrl+I, the same shortcut Composio uses. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/docs/layout.tsx` | Switched to Fumadocs' real chrome: `HomeLayout` (full top navbar) wrapping `DocsLayout` (sidebar), with `links[]` carrying the section tabs, Ask AI, and the console CTA. Wordmark is plain inline content with `nav.url="/"` (Fumadocs' Title wraps it in its own anchor; a nested link broke hydration). Sidebar set `collapsible:false, tabs:false, footer:null, hideSearch:true` (Composio's configuration). Console URL read from env directly so the server module never imports the client-only icons in `lib/site`. |
| `apps/web/app/docs/[[...slug]]/page.tsx` | `footer={{ enabled: false }}` to remove prev/next, matching Composio. |
| `apps/web/app/docs/integrations/[slug]/page.tsx` | `footer={{ enabled: false }}` to remove prev/next on connector pages. |
| `apps/web/app/docs/docs-theme.css` | Ported Composio's navbar + sidebar proportions to warg tokens: 3.5rem header with 36px controls and accent-only active tabs, dense sidebar rows, on-page rail offset; hid the now-duplicate desktop sidebar header (wordmark + "..." menu) since the top navbar carries it. |

## Removed

| File | Reason |
| --- | --- |
| `apps/web/components/docs/docs-navbar.tsx` | The hand-rolled header (skinny, no GitHub) is replaced by Fumadocs' real navbar. |

# Phase: Docs home layout + density pass (Composio proportions)

Layout/spacing/positioning fix for the /docs home and chrome to match Composio's
density and composition, keeping warg's fonts and colors.

## Modified

| File | Reason |
| --- | --- |
| `apps/web/components/docs/landing.tsx` | Hero rebuilt as a tight two-column layout (left: headline + intro + three compact entry cards; right: live Monitor panel) that shares one viewport, two columns from `xl`, stacked below. Entry cards (`QuickstartRow`), bento cards, and `DocCard` compacted: smaller icons, tighter padding, one-line descriptions, shorter demo stages. `Eyebrow` tagged `fd-eyebrow` for section rhythm. |
| `apps/web/content/docs/index.mdx` | Dropped the separate "See it live" feed section (the feed now lives in the hero right column); tightened the section flow. |
| `apps/web/app/docs/docs-theme.css` | Denser sidebar (smaller item text, tight line-height, packed rows, smaller separator margins) and home section rhythm (break above the eyebrow, eyebrow hugs its heading, intro hugs the heading) so sections read tight, not as canyons. |
| `apps/web/components/docs/docs-navbar.tsx` | Fixed mobile navbar overflow on scroll: container clips overflow with tighter gaps, the right cluster never shrinks, and the "Open console" CTA hides below `sm`; header background made more opaque. |

# Phase 1: The Compensation Executor

Every file created or modified in this phase, with the reason.

## Created

| File | Reason |
| --- | --- |
| `packages/core/src/compensation.ts` | Core compensation types (CompensationExecutor, CompensationContext, CompensationResult), the ordered first-match-wins ExecutorRegistry, and the SDK CompensationPoller (5s poll, transport-style backoff, claim -> run handler -> report). |
| `supabase/migrations/20260618000000_connector_credentials.sql` | connector_credentials table for built-in connector keys (Stripe), encrypted at rest, service-role only. |
| `supabase/migrations/20260619000000_compensation_endpoints.sql` | compensation_endpoints table for the account webhook executor (URL + encrypted signing secret + enabled flag). |
| `supabase/migrations/20260620000000_compensation_jobs.sql` | compensation_jobs table (SDK job queue) with the UNIQUE idempotency_key index that makes double-execution structurally impossible, plus the atomic claim_compensation_jobs RPC. |
| `apps/web/lib/executors/registry.ts` | Per-account executor assembly and pure mode lookup (executionModeFor / executionModesFor) in fixed matching order: SDK -> webhook -> Stripe. |
| `apps/web/lib/executors/webhook.ts` | Webhook executor: HMAC-SHA256 signed POST (x-warg-signature, x-warg-idempotency-key), 15s timeout, 2 retries; signature sign/verify helpers. |
| `apps/web/lib/executors/stripe.ts` | Stripe built-in connector: refunds.create, subscription cancel, customer balance debit for reversing a refund (or honest fallback to recorded mode); Idempotency-Key on every call. |
| `apps/web/lib/executors/runtime-registry.ts` | In-memory TTL registry of live SDK pollers (agent id, action types, last seen) feeding executor matching and the Connectors page. |
| `apps/web/lib/compensation-dispatch.ts` | Dispatch layer: match an executor, execute (or enqueue an SDK job), interpret the result as recorded / executed / failed / waiting. |
| `apps/web/app/api/compensations/pending/route.ts` | SDK poll endpoint (warg-key auth): announces the runtime, sweeps expired jobs, atomically claims and returns pending jobs. |
| `apps/web/app/api/compensations/[id]/result/route.ts` | SDK result endpoint: settles the job once, records the compensation or compensation_failed, resumes or stops the cone. |
| `apps/web/app/api/compensations/runtimes/route.ts` | Lists live SDK runtimes for the Connectors page status section. |
| `apps/web/app/api/connectors/route.ts` | Connector credential list (hint only) + create (encrypted with encryptSecret, hint returned). |
| `apps/web/app/api/connectors/[id]/route.ts` | Connector credential delete, scoped to the account. |
| `apps/web/app/api/compensation-endpoints/route.ts` | Webhook config: read (hint only), save URL (secret generated and returned once), enable/disable toggle. |
| `apps/web/app/api/compensation-endpoints/test/route.ts` | Signed test fire against the configured webhook URL, returns the HTTP status. |
| `apps/web/app/console/settings/connectors/page.tsx` | New Settings -> Connectors page: runtime status, compensation webhook config, generic ConnectorRow + 480px Sheet drawer for Stripe. |
| `apps/web/test/executors.test.ts` | Unit tests: registry matching order, webhook signature round-trip and tamper rejection, webhook 2xx/retry contract, Stripe idempotency header and refund/fallback semantics. |
| `apps/web/test/compensation-jobs.test.ts` | Unit + end-to-end tests on the dev store: job idempotency, failed-job reopen, concurrent claim atomicity, repeated undo -> one execution, expiry -> compensation_failed. |
| `CHANGES.md` | This file. |

## Modified

| File | Reason |
| --- | --- |
| `packages/core/src/index.ts` | Export the new compensation module. |
| `packages/core/src/track.ts` | Tracked handle gains registerCompensation: lazily starts the CompensationPoller on first registration, stops it in close(). |
| `apps/web/lib/store.ts` | EventStore interface + Supabase and LocalFile implementations for connectors, compensation endpoints, and the job queue (create with reopen-on-retry, atomic claim, settle, expire). LocalFileStore exported for unit tests. |
| `apps/web/lib/reversibility.ts` | Surgical compensateEvent insertion after the policy allow: dispatch to an executor, record metadata.execution, handle failed (compensation_failed, stop cone) and SDK waiting states; completeSdkJob and sweepExpiredSdkJobs; cone steps and EventReversibility carry execution_mode. |
| `apps/web/app/api/reversibility/rules/route.ts` | Rules are annotated with the executor mode that would handle their inverse (drives coverage panel and labels). |
| `apps/web/app/console/layout.tsx` | Connectors nav item in the Workspace settings group, directly after Connect. |
| `apps/web/components/command-menu.tsx` | Command-menu entry for Settings -> Connectors. |
| `apps/web/app/console/evidence-panel.tsx` | Cone-preview steps gain right-aligned 11px mono mode labels; confirm copy is mode-aware; SDK waiting state ("waiting for your runtime") with job polling, skeletons not spinners. |
| `apps/web/app/console/reversibility/page.tsx` | Recent reversals rows gain the mode label; Execution coverage panel added to the stats row using the existing proportion-bar grammar. |
| `apps/web/pages/docs/reversibility.mdx` | New "Executed vs recorded compensation" section: executor table in matching order, registerCompensation example, webhook payload + signature verification snippet. |
| `apps/web/pages/docs/sdk.mdx` | registerCompensation added to the handle table plus the poller lifecycle note. |
| `apps/web/pages/docs/api-reference.mdx` | The four new endpoint groups: compensations pending/result, connectors CRUD, compensation-endpoints + test. |
| `apps/web/vitest.config.ts` | Mirror the Next.js "@/" path alias so tests can load lib modules. |
| `supabase/schema.sql` | Canonical schema updated with the three new tables and the claim RPC. |
| `test-agents/src/agents/support-agent.ts` | Integration wiring: registers an SDK compensation handler for "charge" (the inverse of issue_refund) and can stay alive via WARG_COMPENSATION_LISTEN_MS so console undo executes through the runtime. |

## Untouched by design

Hashing/canonicalization, append_batch, the policy engine, the gateway,
projection internals (deriveWorld/executeInverse), Approvals, and all
marketing/landing files. The events table schema is unchanged; the new
action_type compensation_failed and metadata.execution ride the existing
schema. outcome.applied / outcome.executed keep their projection meaning;
metadata.execution.mode is the only source of truth for executed/recorded
labels.

# Phase 2: The MCP Door + Approvals That Resume

Every file created or modified in this phase, with the reason.

## Created

| File | Reason |
| --- | --- |
| `supabase/migrations/20260621000000_sdk_runtimes.sql` | sdk_runtimes table: durable SDK poller presence (upsert on every poll), serverless-safe replacement for in-memory liveness as the source of truth. |
| `supabase/migrations/20260622000000_mcp_servers.sql` | mcp_servers table (slug, upstream URL, encrypted auth + hint, default agent, record_full_traffic, hold window) plus the inverse_tool jsonb column on reversibility_rules. |
| `supabase/migrations/20260623000000_approval_grants.sql` | approval_grants table (UNIQUE per approval event, fingerprint, TTL) and the atomic consume_approval_grant RPC: armed -> consumed in one statement so a grant can never execute twice. |
| `apps/web/lib/gateway-shared.ts` | Shared door spine extracted from the gateway: decide (first-match-wins, fail-open), applyTier (most-restrictive-wins), recordEvent/fireRecord (atomic append), wargKeyFrom/resolveWargAccount. Used by the gateway and the MCP proxy; no forked copies. |
| `apps/web/lib/approval-grants.ts` | Approve-then-retry grants: canonical call fingerprint (SHA-256 of tool + arguments + agent), armGrantForApproval, tryConsumeGrant (atomic one-shot). |
| `apps/web/lib/mcp.ts` | MCP plumbing shared by the proxy route and the executor: JSON-RPC helpers, tool-level verdict shapes, upstream forwarding with decrypted auth, SSE/JSON response reader, minimal MCP client, argsTemplate resolution, outcome truncation. |
| `apps/web/lib/executors/mcp.ts` | The "mcp" compensation executor: runs a rule's inverse tool against the registered upstream server with templated args and the compensate:<id> idempotency key. |
| `apps/web/app/api/mcp/[slug]/route.ts` | The MCP proxy (third capture path): authenticate, map MCP session to the warg chain, passthrough plumbing, intercept tools/call with the shared policy decision + grant check, hold-open approvals with progress heartbeats, forward byte-for-byte, record fire-and-forget. |
| `apps/web/app/api/mcp-servers/route.ts` | MCP server config: list (hint only) and upsert (auth encrypted on write, hint returned). |
| `apps/web/app/api/mcp-servers/[id]/route.ts` | MCP server delete, scoped to the account. |
| `apps/web/app/api/approvals/status/route.ts` | Long-poll decision status for the SDK's waitForDecision: pending / approved / denied plus the grant state. |
| `packages/core/src/approval.ts` | waitForDecision long-poll helper (timeout, abort, backoff on errors) used by the Tracked handle. |
| `packages/mcp-proxy/package.json` | New npx-able package @accountability/mcp (bin: warg-mcp). |
| `packages/mcp-proxy/tsconfig.json` | Build config for the CLI. |
| `packages/mcp-proxy/src/cli.ts` | Stdio MCP wrapper: spawns the local server, bridges stdio, intercepts tools/call in-process reusing @accountability/core (policy fetch, recorder, waitForDecision), same verdict shapes and retry contract as the hosted proxy. |
| `apps/web/app/console/settings/connect/connect-tabs.tsx` | Connect page Level-3 tabs Gateway / MCP / SDK: MCP server list rows with warg endpoint CopyField, the 480px add/configure Sheet drawer, client config snippets, and the SDK snippet tab. |
| `apps/web/pages/docs/mcp.mdx` | New MCP proxy doc mirroring the gateway page: lifecycle, identity, verdict mapping with JSON bodies, hold window, the retry contract stated plainly, CLI usage, what's captured, FAQ. |
| `apps/web/test/mcp-door.test.ts` | Phase 2 tests: verdict shapes, grant lifecycle (concurrent one-shot consume, fingerprint mismatch, TTL, deny arms nothing), proxy auth/session mapping/block/retry-once-upstream, mcp executor end to end, durable sdk presence. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/lib/gateway.ts` | Uses the extracted shared helpers; before a require_approval returns, the call fingerprint is checked against armed grants (consume -> bypass once -> link via metadata.approval_id); 202 body carries approval_id and the retry contract. Forwarding/streaming untouched. |
| `apps/web/lib/store.ts` | EventStore interface + both implementations for sdk_runtimes (upsert/list), mcp_servers (list/get/save/delete, auth ciphertext never returned to callers), approval_grants (arm/consume-atomic/get); InverseTool type on reversibility rules. |
| `apps/web/lib/executors/runtime-registry.ts` | Durable presence: recordRuntimePoll upserts the table, liveRuntimesDurable/runtimeCoversDurable read it (30s window); in-memory map demoted to a same-instance fast path. |
| `apps/web/lib/executors/registry.ts` | Fourth executor kind "mcp"; matching order SDK -> webhook -> mcp -> Stripe; liveness reads the durable table; mode lookups accept the rule's inverse_tool. |
| `apps/web/lib/executors/stripe.ts` | API base from WARG_STRIPE_API_BASE (default https://api.stripe.com), same runtime-env pattern as WARG_OPENAI_UPSTREAM. |
| `apps/web/lib/compensation-dispatch.ts` | Threads the rule's inverse_tool into mode resolution and registry assembly. |
| `apps/web/lib/reversibility.ts` | Rules load and carry inverse_tool; cone building and dispatch pass it through so MCP-backed inverses resolve and label correctly. |
| `apps/web/app/api/compensations/pending/route.ts` | Poll now records durable runtime presence (recordRuntimePoll). |
| `apps/web/app/api/compensations/runtimes/route.ts` | Lists runtimes from the durable table. |
| `apps/web/app/api/reversibility/rules/route.ts` | inverse_tool accepted on write and used for executor-mode annotation. |
| `apps/web/app/api/approvals/route.ts` | Approval arms a one-shot retry grant (denial arms nothing); response carries the grant state. |
| `apps/web/app/api/events/route.ts` | SDK ingest consumes the grant when an event carries metadata.approval_id (the SDK retry path). |
| `packages/core/src/index.ts` | Export the approval module. |
| `packages/core/src/track.ts` | Tracked gains waitForDecision; wrap meta gains awaitApproval, wiring the hold -> wait -> retry-once flow. |
| `packages/core/src/policy.ts` | PolicyBlockedError carries the held event id so callers can wait on the decision. |
| `packages/core/src/adapters/base.ts` | instrumentTool records the held event id and, with an onHold hook, retries the wrapped function once on approval (stamping metadata.approval_id). |
| `packages/core/src/adapters/generic.ts` | wrap meta accepts awaitApproval / onHold. |
| `apps/web/app/console/settings/connect/page.tsx` | Renders the new ConnectTabs (Gateway tab is the existing quickstart unchanged). |
| `apps/web/app/console/monitor/approvals/page.tsx` | Decided rows stay visible with the grant state (armed for retry until <time> / consumed / expired; denial arms nothing); banner copy states the retry contract honestly. |
| `apps/web/app/console/events-view.tsx` | Capture-path chip (gateway / mcp / sdk) in the action_type cell: mono, 11px, grey, no color. |
| `apps/web/app/console/evidence-panel.tsx` | "Captured via" row in Identifiers (door + mcp server); "via MCP" mode label and mode-aware confirm copy for MCP-backed inverses. |
| `apps/web/app/console/reversibility/page.tsx` | "via MCP" added to the honest mode labels. |
| `apps/web/lib/event-format.ts` | captureDoor helper deriving the door from metadata.gateway (shared by the events grid and the evidence panel). |
| `apps/web/components/command-menu.tsx` | "Add MCP server" action. |
| `apps/web/pages/docs/_meta.ts` | MCP proxy added to the docs sidebar after Gateway. |
| `apps/web/pages/docs/index.mdx` | Connect section is now three cards (Gateway, MCP, SDK) with the honest layering line: the gateway gates the model, MCP gates the action, the SDK gates your code. |
| `apps/web/pages/docs/gateway.mdx` | Grant check documented in the lifecycle; new "Approve, then retry" section. |
| `apps/web/pages/docs/approvals.mdx` | "What approving does" rewritten around the grant contract (fingerprint, 10 minutes, atomic one-shot, any door) with the SDK awaitApproval/waitForDecision example. |
| `apps/web/pages/docs/reversibility.mdx` | mcp executor row in the matching table; "MCP inverse tool" section with the argsTemplate example; via MCP label. |
| `apps/web/vitest.config.ts` | Forks pool: store-backed test files chdir into temp dirs, and worker threads share one cwd. |
| `supabase/schema.sql` | Canonical schema updated with the three new tables, the inverse_tool column, and the consume RPC. |
| `pnpm-lock.yaml` | New workspace package @accountability/mcp. |

## Untouched by design

Hashing/canonicalization, append_batch internals, policy engine internals,
projection internals, the LLM gateway's forwarding/streaming behavior (only
the grant check was added before the require_approval return), the Evidence
panel layout beyond the chip and grant state, and all marketing/landing
files. Verdicts at the MCP door are tool-level results, never protocol
errors. Decrypted upstream auth lives only inside the request that needs it
and is never logged, recorded, or returned.

## Phase 2 micro-fixes

| File | Reason |
| --- | --- |
| `apps/web/app/api/mcp/[slug]/route.ts` | Effective hold clamped to min(hold_window_seconds, 50): the route runs with maxDuration = 60, so a longer hold would be killed mid-stream by the platform. pollDecision now reads the grant row first (armed at decision time, keyed by the held event id, cannot scroll out of a query window) and only scans decision events, with bounded paging, to distinguish denied. |
| `apps/web/app/api/mcp-servers/route.ts` | hold_window_seconds validated 5..50 (was 5..300). |
| `apps/web/app/console/settings/connect/connect-tabs.tsx` | Add server drawer clamps the hold window to 5..50 and says why. |
| `apps/web/pages/docs/mcp.mdx` | Hold-window section states the 5..50 range and the platform ceiling. |
| `apps/web/test/mcp-door.test.ts` | Deflake: neutralize the file store's best-effort touchApiKey, whose non-atomic write could race a concurrent key-resolve read into a spurious 401. |

## Phase 3 — Approvals where humans live (Slack)

Every pending approval can now be decided from Slack with one click, through
the SAME decision writer the console uses: one approval_decision event, one
retry grant, identical evidence. Slack is a remote control; the console stays
the source of truth.

| File | Reason |
| --- | --- |
| `apps/web/lib/approval-decision.ts` | The single shared decision writer, extracted from the approvals route: appends the hash-chained approval_decision event, arms the grant on approve, and is idempotent (grant-row lookup first, then a bounded 5-page scan), so console and Slack cannot fork two decision paths. |
| `apps/web/lib/notify-slack.ts` | Slack config (one encrypted JSON blob on connector_credentials, hint = channel id), v0 HMAC signature verification with the 5 minute replay window, the Block Kit approval card (agent + tool + salient input, matched rule, event id, Approve/Deny), decided-state blocks, and the fire-and-forget notifyPendingApproval that never delays or fails the request path. |
| `apps/web/app/api/slack/interactions/route.ts` | The buttons' request URL: verifies the signature against the raw body before any side effect, routes the decision through the shared writer with approved_via: "slack" and the Slack user identity, converges the card via chat.update, and treats a double click as a no-op refresh. |
| `apps/web/app/api/slack/test/route.ts` | "Send test message": posts a sample approval card with the saved credentials and returns Slack's verdict, admin-gated, token never echoed. |
| `apps/web/app/api/approvals/route.ts` | POST now delegates to the shared decision writer (no second writer); GET also returns recent decisions with via/approver/grant so the queue can show rows decided elsewhere. |
| `apps/web/app/api/connectors/route.ts` | Provider "slack" accepted: { bot_token, signing_secret, channel_id } encrypted as one blob, hint = channel_id (an identifier, not secret material). |
| `apps/web/lib/gateway.ts` | require_approval branch fires the Slack card after recording the pending event (same discipline as fireRecord). |
| `apps/web/app/api/mcp/[slug]/route.ts` | The MCP hold fires the Slack card once, covering both the hold-open and no-progressToken paths. |
| `apps/web/app/api/events/route.ts` | SDK ingest fires the Slack card for events arriving with status "pending". |
| `apps/web/app/console/settings/connectors/page.tsx` | "Notifications" section above Stripe with a Slack ConnectorRow; 480px drawer: bot token, signing secret, channel ID, chat:write guidance, 4 numbered setup steps + docs link, Send test message with inline result. Connected chip now shows the provider-appropriate hint. |
| `apps/web/app/console/monitor/approvals/page.tsx` | A pending row decided elsewhere moves to the decided strip with its source; rows decided via Slack append "via Slack" in the existing 11px mono grey decided line. |
| `apps/web/pages/docs/approvals.mdx` | "Deciding from Slack": setup steps, the signature verification note, the identity recorded, and the honest line that Slack drives the same decision path. |
| `apps/web/pages/docs/api-reference.mdx` | /api/slack/interactions and /api/slack/test documented under Approvals. |
| `apps/web/test/slack-approvals.test.ts` | Signature verification (valid, tampered, stale); double-click idempotency (one decision, one grant); deny arms nothing; approver identity in metadata; a down Slack API never fails ingest. |

Untouched by design: hashing/canonicalization, append paths, policy engine
internals, the executor layer, projection internals, marketing files. Bot
tokens and signing secrets are encrypted at rest and never logged or returned.

## Phase 4 — The Article 12 evidence pack

One click produces an evidence bundle a regulator can verify WITHOUT trusting
warg: Ed25519 receipts on decisions and compensations, signed Merkle
checkpoints (externally anchorable), and a zip export whose verify.mjs
recomputes everything offline with zero dependencies.

| File | Reason |
| --- | --- |
| `apps/web/lib/signing.ts` | The deployment Ed25519 keypair: WARG_SIGNING_KEY seed wins, else generated once and persisted with the seed AES-256-GCM encrypted; all signatures over the canonical form (serializeForHash / canonicalize), never JSON.stringify; receipt sign/verify helpers. The seed never leaves the server. |
| `apps/web/lib/merkle.ts` | Minimal Merkle root (root only, v1): domain-separated leaf/node hashing, odd node carried up, deterministic for sorted inputs. |
| `apps/web/lib/checkpoint.ts` | createCheckpoint: Merkle root over every session head (sorted by session_id), signed payload, stored row, fire-and-forget POST to WARG_ANCHOR_URL with the outcome recorded honestly in publish_status. |
| `apps/web/lib/approval-decision.ts` | Decision events now carry metadata.receipt (signed pre-receipt canonical payload, inside metadata so the event hash covers it); signing failures never block the decision. |
| `apps/web/lib/reversibility.ts` | Compensation events carry the same metadata.receipt, attached in recordCompensation. |
| `apps/web/lib/store.ts` | signing_keys + integrity_checkpoints + sessionHeads on both backends (Supabase RPC / file-store group-by); StoredSigningKey, SessionHead, StoredCheckpoint types. |
| `apps/web/lib/zip.ts` | Minimal stored-method zip writer (local headers, central directory, EOCD) so the bundle needs no archive dependency. |
| `apps/web/lib/export-bundle.ts` | The bundle builder: full sessions in chain order (a partial chain cannot be verified), recomputed per-session verifyChain, decision/reversal logs, policy snapshot, in-range checkpoints, printable report.html, signed manifest; 50k event cap. |
| `apps/web/lib/verify-script.ts` | The verify.mjs template embedded in every bundle: zero-dependency, ~150 commented lines that check file hashes, verify the manifest signature against the embedded public key, and recompute every session chain, naming the first broken event. |
| `apps/web/app/api/export/route.ts` | POST /api/export { account_id?, agent_ids?, from, to } → the zip; 413 with a clear message above the cap; read-only. |
| `apps/web/app/api/integrity/public-key/route.ts` | The deployment public key (key_id + base64 raw), for out-of-band verification. |
| `apps/web/app/api/checkpoints/route.ts` | GET list + POST "Checkpoint now" for the console. |
| `apps/web/app/api/cron/checkpoint/route.ts` | 6-hourly Vercel cron: one signed checkpoint per account; CRON_SECRET-gated when set. |
| `apps/web/vercel.json` | crons entry: /api/cron/checkpoint every 6 hours. |
| `apps/web/app/console/settings/security/integrity-section.tsx` | Settings → Security "Integrity" section: public key CopyField, key id, checkpoint list (time, truncated mono root, anchored/state chip), Checkpoint now, and the honest no-anchor line. |
| `apps/web/app/console/settings/security/page.tsx` | Mounts the Integrity section. |
| `apps/web/app/console/export-sheet.tsx` | The 480px Export sheet: agent multi-select, date range, Generate, mono-filename download link, skeleton while generating. |
| `apps/web/app/console/events-view.tsx` | Export button in the Events toolbar. |
| `apps/web/pages/docs/evidence-export.mdx` | New page: bundle contents, the three verify commands, the receipt + checkpoint model, the anchor-independence honesty line, and the Article 12 mapping phrased as "designed to support". |
| `apps/web/pages/docs/_meta.ts` | Evidence export in the sidebar under Govern. |
| `apps/web/pages/docs/api-reference.mdx` | /api/export, /api/integrity/public-key, /api/checkpoints documented. |
| `apps/web/test/evidence-pack.test.ts` | Receipt verifies / fails on tamper; checkpoint root deterministic + signature verifies; manifest signature fails on a flipped byte; verify.mjs run as a child process passes pristine and names the exact tampered event. |
| `supabase/migrations/20260624000000_integrity.sql` | signing_keys + integrity_checkpoints tables and the session_heads RPC. |
| `supabase/schema.sql` | Canonical schema updated with the same. |

Untouched by design: hashing/canonicalization internals, append paths, the
policy engine, the executor layer, the doors, marketing files. Export never
mutates events. No retention deletion: chains must never be partially deleted
(retention enforcement is a later, explicit decision). The signing seed is
never logged or returned; only key_id and the public key leave the server.

# Settings refit + Phase 4 fixes

A presentation-only refactor of the console settings tree to the single-column
Stripe/Linear model (full-width cards, dense 52px rows, edit-in-drawer). No
behavior, API, data, or route changes: every action still hits its original
endpoint. Plus three test-only fixes to the Phase 4 evidence-pack suite.

## Phase 4 test fixes

| File | Reason |
| --- | --- |
| `apps/web/test/evidence-pack.test.ts` | Manifest tamper now bumps `totals.events` (a guaranteed byte change the signature covers) instead of the `generated_at` slice that could re-create the same string ~10% of runs; pinned a constant `WARG_SIGNING_KEY` seed so signatures and the embedded verify.mjs public key are deterministic; verify.mjs child-process test now asserts exit code 0 on the pristine bundle and non-zero on the tampered one. No signing/export/verify logic touched. |

## Settings primitives

| File | Reason |
| --- | --- |
| `apps/web/app/console/settings/ui.tsx` | Added the literal primitives: `PageHeader`, `StateRow` (52px, min-w-0 truncating body), `StatusChip`/`StatusDot`, `CardFooter`, `EmptyState`, `CodeBlock` (labelled, copyable), `QuietButton`. `Section` now takes a `mode` ("list" | "form" | "bare") and an optional `footer`; its h2 dropped from 15px semibold to 13px medium. No font-semibold/bold remains in the settings tree. |
| `apps/web/app/console/settings/layout.tsx` | Centered column tightened to `max-w-[680px]` with no flex gap; sections own their `mt-10` spacing. |

## Pages refit

| File | Reason |
| --- | --- |
| `apps/web/app/console/settings/page.tsx` | General: PageHeader + a FORM section; environment badge is now a StatusChip, account id uses tabular-nums. |
| `apps/web/app/console/settings/appearance/page.tsx` | PageHeader + a single FORM section. |
| `apps/web/app/console/settings/api-keys.tsx` | PageHeader; create controls in a FORM card with the "New key" action in a CardFooter; active keys as a LIST of StateRows; one-time reveal as a bare CodeBlock; removed the nested reveal box. |
| `apps/web/app/console/settings/security/page.tsx` | PageHeader; access state as a FORM section (StatusChip + read-only Switch); removed the nested callout box. |
| `apps/web/app/console/settings/security/integrity-section.tsx` | Public key in a bare CodeBlock, key id in a one-row card, checkpoints as a LIST of StateRows with anchored/internal chips, "Checkpoint now" in a CardFooter, the no-anchor honesty line as the section description. |
| `apps/web/app/console/settings/connectors/page.tsx` | PageHeader "Connectors / How warg acts on the world when you undo." Four LIST sections — Notifications (Slack StateRow), Your runtime (StateRow per runtime, chip-wall moved to a read-only View drawer, EmptyState shows the registerCompensation CodeBlock), Compensation webhook (one StateRow; URL/secret-once/enabled/send-test moved into a Sheet, inline form + nested box deleted), Connectors (Stripe StateRow). Shared DrawerHeader/DrawerFooter chrome. |
| `apps/web/app/console/settings/connect/connect-tabs.tsx` | Gateway/MCP/SDK tabs kept; each tab body is now a numbered stepper (Resend pattern, 22px nodes + spine). Gateway: Get your key / Point your base URL / Send a request / Watch it arrive. MCP: Register a server (StateRow list + Add drawer) / Point your client / Call a tool / Watch it arrive. SDK: Install / Wrap your tools / Watch it arrive. MCP server drawer title de-bolded. |
| `apps/web/app/console/settings/connect/connect-quickstart.tsx` | Reduced to the reusable Gateway building blocks the stepper composes (ApiKeyField, ProviderKeyField, WaitingIndicator, snippetFor, provider logos); removed the old PathChooser / Quickstart disclosure / Section wrapper and the ad-hoc `<pre>`. |
| `apps/web/app/console/settings/members/page.tsx`, `billing/page.tsx` | Unchanged; ComingSoon now renders a PageHeader (the icon-box pattern is preserved as the only allowed icon block). |

Docs reviewed: every /docs reference is to a section or route name (Connect,
Connectors → Notifications, MCP, API keys, Security) — all unchanged by this
presentation refit — so no doc copy described the old layout or needed editing.
README unchanged: no features added or removed.

# Restructuring I — lifecycle wiring + Evidence panel

Wires the four pillars into one visible decision lifecycle. Reversibility is now
classified at capture (stamped on every event), exposed to the policy engine as
a matchable condition, and the whole verdict resolution is captured as one
structured decision trace persisted on the event. The Evidence panel becomes
operational: a run timeline, a plain-English decision block, an impact line, and
navigation. No hashing, append path, or canonicalization changed — all new data
rides in `metadata` and is hash-covered automatically. Every new field is
optional with a compute-on-read / render-fallback path for pre-existing events.

## Backend — lifecycle wiring (Part A)

| File | Reason |
| --- | --- |
| `packages/core/src/policy.ts` | Added the `ReversibilityClass` taxonomy, the pure `classifyAction(actionType, toolName, inputs, rules)` classifier and its `DEFAULT_REVERSIBILITY_CLASSES`, the reserved `reversibility_class` condition field (string `==`/`!=` via a new optional `PolicyCondition.value`), `action_type: "*"` wildcard matching, the `reversibilityClass` field on `PolicyEvalContext`, and the `DecisionTrace` interface. All additive; first-match-wins and existing operators unchanged. |
| `packages/core/src/recorder.ts` | SDK ingest stamps `metadata.reversibility_class` (via `classifyAction`) when absent and passes the class into `PolicyEngine.evaluate`, so SDK-captured events carry the class and class rules fire in-process. |
| `packages/core/src/adapters/base.ts` | `instrumentTool` builds a `DecisionTrace` (tier "not enforced") for intercepted blocked/pending events and stores it at `metadata.decision`, so the SDK path produces the same trace shape as the doors. |
| `apps/web/lib/reversibility.ts` | Exported a `classifyAction` wrapper that layers DB rule overrides on the core classifier; `compensateEvent` passes the inverse action's class to the policy re-evaluation. |
| `apps/web/lib/gateway-shared.ts` | `decide` accepts a per-call `classOf` so class rules fire; new `resolveDecision` orchestrates policy → tier → one `DecisionTrace` (with `rule_id`), identical for gateway and MCP, failing open with `fail_open` set; `recordEvent` stamps `metadata.reversibility_class` from the 30s-cached rules (no extra DB round-trip), caller-supplied class wins. |
| `apps/web/lib/gateway.ts` | Replaced the inline `decide`/`applyTier` pair with `resolveDecision`; blocked/pending records carry the `trace` at `metadata.decision`; approval-grant allows record `final: "allow", grant: true`. |
| `apps/web/app/api/mcp/[slug]/route.ts` | Same switch to `resolveDecision`; `forwardAndRecord`/`holdForApproval` thread the `trace` into `metadata.decision`; grant consumption marks the trace `allow`/`grant`. |
| `apps/web/app/api/policies/route.ts` | Zod `Condition` schema gains an optional string `value` and makes `threshold` optional when `value` is present, so class conditions round-trip through the existing `conditions` JSONB. |
| `packages/core/test/policy.test.ts` | Tests for `classifyAction` purity/determinism/override and the `reversibility_class` condition (fires on irreversible, ignores other classes, no-match when class absent, `!=`). |
| `apps/web/test/lifecycle-wiring.test.ts` | New: `resolveDecision` trace shape + gateway/MCP parity, `recordEvent` class stamping (and extraMeta override), and a mixed stamped/unstamped session that still verifies via `verifyChain` (backward-compat, hash/append untouched). |

## Governance Rules — the irreversible template (A2)

| File | Reason |
| --- | --- |
| `apps/web/app/console/governance/rules/rule-drawer.tsx` | One-click "Require approval for irreversible actions" starting template (suggested, not auto-enabled); `Draft` preserves class conditions across edit/preview/save. |
| `apps/web/app/console/governance/rules/shared.tsx` | `Condition`/`GuardRule` gain optional `value`; `condText` renders class conditions ("class is irreversible"); `RuleSentence` shows "any action" for `action_type: "*"`. |

## Frontend — Evidence panel (Part B)

| File | Reason |
| --- | --- |
| `apps/web/app/console/evidence-panel.tsx` | Added the run/session `TimelineStrip` (sibling fetch, time order, active node ringed, "+N more" → View run), the `DecisionBlock` (plain-English sentence from `metadata.decision` with an expandable structured trace; falls back to today's policy row when absent), an impact line, a navigation row (`NavButton`s for View run / Agent activity / Governing rule), and reasoning given real space (primary for `llm_completion`, omitted when absent). Forensic sections (verdict, tamper, hash chain, reversibility, raw payloads, identifiers) unchanged. |
| `apps/web/lib/event-format.ts` | New `impactLine(e)` surfaces the salient business quantity (currency with thousands separators, order, customer, action tag) or null; reused the existing `summarize` field detection. |
| `apps/web/app/console/events-view.tsx` | A `session` filter (URL-mirrored, chip, query param), a cross-page event cache so the panel can open off-page siblings, a stable `cacheSiblings` callback, and the new panel callbacks (`onViewRun`, `onViewAgent`, `onOpenRule`, `onSiblingsLoaded`). |
| `apps/web/app/console/governance/rules/page.tsx` | Opens a specific rule once when deep-linked with `?rule=<id>` (the panel's "Governing rule"), then clears the param. |

## Docs & roadmap

| File | Reason |
| --- | --- |
| `docs/internal/ARCHITECTURE.md` | Corrected the stale "Build phases" list to the true done/remaining state (Part 0). |
| `apps/web/pages/docs/policies.mdx` | Documented the `reversibility_class` condition (reserved field, `value` comparand, `action_type: "*"`) and the one-click irreversible template; updated the limits note. |
| `apps/web/pages/docs/reversibility.mdx` | Documented classify-at-capture (`metadata.reversibility_class`, compute-on-read fallback) and the `metadata.decision` trace built identically across doors. |
| `README.md` | Capability table Intercept row notes rules can match the action's reversibility class. |

Untouched by design: canonicalization/hashing, `append_batch`, the integrity
verifier, the executor layer's execution logic, the doors' forwarding/streaming,
marketing files. All 40 core + 70 web tests green.

# Phase 6 — Redaction + fail-closed

Strip PII from recorded evidence before it is hashed (cards, SSNs, secrets,
custom rules), and add an opt-in per-rule / per-agent fail-closed posture without
disturbing the fail-open invariant. Both additive; neither changes hashing or the
append path. 49 core + 74 web tests green.

## Created

| File | Reason |
| --- | --- |
| `packages/core/src/redaction.ts` | Pure, framework-neutral redaction engine: Luhn-gated card / SSN / secret-prefix / email / phone detectors (email + phone default off), custom key-path-glob or regex rules, recursive non-mutating walk returning a redacted copy + `{path,type}` records (never values). |
| `packages/core/test/redaction.test.ts` | Detector + Luhn-gate + custom-rule + purity/honesty tests. |
| `apps/web/app/api/redaction/route.ts` | GET/PUT the per-account RedactionConfig (defaults merged in); PUT shared-secret protected like the policy/trust writers. |
| `apps/web/app/console/settings/security/redaction-section.tsx` | Settings → Security Redaction section: built-in detector StateRows with toggles, custom-rule list, 480px Sheet editor with a live "test against sample" preview. |
| `apps/web/test/redaction-failclosed.test.ts` | recordEvent stores only placeholders + path-only `metadata.redactions` and still verifies; forwarded object untouched; per-rule and per-agent fail-closed via resolveDecision/decide. |
| `supabase/migrations/20260625000000_redaction_and_failclosed.sql` | `redaction_config` table + additive `policies.on_error` column (per-agent fail_mode rides on the trust event, no schema change). |

## Modified

| File | Reason |
| --- | --- |
| `packages/core/src/index.ts` | Export the redaction module. |
| `packages/core/src/policy.ts` | `Policy.on_error`; per-rule fail-closed inside `evaluate` (a throwing rule blocks when `closed`, else skips); engine-level error returns `{decision:"allow", error:true}` so a caller can upgrade; `PolicyDecision.error/failClosed/reason`; `DecisionTrace.fail_closed`. |
| `packages/core/src/recorder.ts` | Redact inputs/outcome/reasoning BEFORE sealing (SDK events seal client-side); stamp `metadata.redactions`; `redaction` option (defaults on, `false` disables). |
| `packages/core/src/track.ts` | Thread the `redaction` option through to the recorder. |
| `apps/web/lib/gateway-shared.ts` | recordEvent redacts before hashing (cached account config, no extra round-trip) and stamps `metadata.redactions`; `decide`/`resolveDecision` take a per-agent failMode, honour per-rule `on_error` and engine-error fail-closed, and set `trace.fail_closed`; tier cache also loads redaction config + per-agent fail_mode. |
| `apps/web/lib/store.ts` | `getRedactionConfig`/`saveRedactionConfig` (Supabase + dev file store); thread `policies.on_error` through the row mapping, writing it only when `closed` so unmigrated DBs keep working. |
| `apps/web/app/api/policies/route.ts` | Accept `on_error` on POST/PATCH. |
| `apps/web/app/api/governance/trust/route.ts` | Accept and persist per-agent `fail_mode` on the trust event (sticky across tier changes); expose it in GET. |
| `apps/web/app/console/governance/rules/rule-drawer.tsx` | "On evaluation error" select (Allow through / Block) with the honest tradeoff copy. |
| `apps/web/app/console/governance/rules/shared.tsx` | `GuardRule.on_error`. |
| `apps/web/app/console/governance/tiers/page.tsx` | Per-agent "Failure mode" column (Fail open / Fail closed) with the outage-warning copy. |
| `apps/web/app/console/evidence-panel.tsx` | "N fields redacted" note (expandable to paths + types) above the payloads; placeholders render inline in the existing mono style. |
| `apps/web/app/console/settings/security/page.tsx` | Mount the Redaction section. |
| `supabase/schema.sql` | Canonical copy of the redaction_config table + policies.on_error column. |
| `apps/web/pages/docs/redaction.mdx` (new) + `_meta.ts` | Redaction doc: evidence-only guarantee, detectors, custom rules, SDK note; sidebar entry. |
| `apps/web/pages/docs/policies.mdx` | Per-rule `on_error` section. |
| `apps/web/pages/docs/trust-tiers.mdx` | Per-agent failure mode + the fail-open invariant. |
| `README.md` | Capability table: Record row notes redaction-before-hashing; Intercept row notes per-rule/per-agent fail-closed. |

Untouched by design: canonicalization/hashing, `append_batch`, the integrity
verifier, the executor execution logic, the doors' forwarding. Fail-open remains
the default at every scope; redaction never alters forwarded traffic and stores no
unredacted copy.

# Settings II — scaffold shell + connector catalog

Presentation/IA only: every settings page moves to a wide two-column scaffold
(left rail = title + description, right = content), Connectors becomes a grouped
connector catalog, and the Connect provider chips fold into the Gateway base-URL
step. No endpoints or behavior changed. 49 core + 74 web tests green.

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/console/settings/ui.tsx` | New `ScaffoldContainer` (centered max-w-[1100px] frame), `ScaffoldSection` (two-column grid, stacks below lg, every section carries a left-rail description), and `SettingsCard` (the bordered list/form card for the right column); `ComingSoon` migrated to the scaffold. |
| `apps/web/app/console/settings/layout.tsx` | Drop the old centered max-w-[680px] wrapper so each page owns its scaffold width. |
| `apps/web/app/console/settings/page.tsx` | General page on the scaffold (Workspace section). |
| `apps/web/app/console/settings/appearance/page.tsx` | Appearance page on the scaffold (Interface section). |
| `apps/web/app/console/settings/api-keys.tsx` | API keys on the scaffold: New key / Create a key / Active keys sections, reveal-first ordering. |
| `apps/web/app/console/settings/security/page.tsx` | Security on the scaffold; order Access → Redaction → Integrity. |
| `apps/web/app/console/settings/security/redaction-section.tsx` | Redaction + Custom rules as ScaffoldSections with SettingsCards. |
| `apps/web/app/console/settings/security/integrity-section.tsx` | Signing key + Checkpoints as ScaffoldSections with SettingsCards. |
| `apps/web/app/console/settings/connectors/page.tsx` | Connector catalog: bordered `ConnectorCard` (16px mark + name, status chip, line-clamp-2 description, Configure/Connect or disabled Soon) in a `sm:grid-cols-2 lg:grid-cols-3` grid, grouped Payments / Communication / Developer / Data / CRM (functional first). Stripe, Slack, Compensation webhook, and Your runtime/SDK open the existing 480px Sheets; the rest are roadmap placeholders with no backend. Marks fall back to a neutral lettered tile when no icon component is present. |
| `apps/web/app/console/settings/connect/connect-tabs.tsx` | Connect on the scaffold; provider chips (openai/anthropic/n8n) moved into the Gateway tab's "Choose your provider" base-URL step (no longer a top-level concept), showing the selected provider's base URL. Connect (inbound) and Connectors (outbound) stay separate. |

Untouched by design: all settings API endpoints and drawer behavior, the
governance/monitor surfaces, and marketing files.

# Restructure — task-based nav + rail legibility + polish

IA + presentation only: regroup the console into task-based areas
(Observe / Govern / Recover), make the rail always-labeled (no icon-only resting
state), promote Integrity + evidence export to a first-class Recover page, and
polish each surface to lead with its answer. Routes are unchanged; only visible
labels, grouping, and layout move. No feature removed. 49 core + 74 web tests
green; tsc clean (pre-existing `test/mcp-door.test.ts` type warnings unrelated).

## Created

| File | Reason |
| --- | --- |
| `apps/web/app/console/integrity/page.tsx` | New Recover → Integrity destination: signing key, checkpoint history + "Checkpoint now", and a primary "Export evidence" button that opens the existing export Sheet (no new export logic). |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/console/layout.tsx` | Replace the icon rail + per-area Level-2 panels with one always-labeled, grouped rail: Overview, then Observe (Activity / Approvals+count / Agents / Costs), Govern (Rules / Trust tiers / Rule activity), Recover (Reversibility / Integrity), with Settings + Docs pinned below a divider. Only Settings keeps a Level-2 panel (its pages are not in the rail); ⌘. still collapses it. Quiet, non-interactive group headers. |
| `apps/web/app/console/settings/appearance/page.tsx` | Drop the now-dead sidebar-mode picker (the rail is fixed and always labeled); keep Theme. |
| `apps/web/components/command-menu.tsx` | ⌘K palette regrouped into Observe / Govern / Recover; "Events"→"Activity", add Costs, Trust tiers, Rule activity, Reversibility, Integrity. |
| `apps/web/app/console/settings/security/page.tsx` | Remove the duplicated Integrity section (now its own Recover page); Redaction stays. |
| `apps/web/app/console/settings/security/integrity-section.tsx` | Deleted; content relocated to `/console/integrity`. |
| `apps/web/app/console/governance/activity/page.tsx` | Page header "Activity" → "Rule activity". |
| `apps/web/app/console/page.tsx` | Overview leads with a one-line health line under the title (calm when clear, else linked "N actions need your review · M integrity issues"); KPI strip reranked act-now first (Approvals, Blocked → status=blocked) then context; Verified links to integrity=tampered and reads "N failed verification"; Active agents 0 reads "no activity in 24h"; sparse activity chart renders a calm baseline + "Collecting events…" instead of one tall bar. |
| `apps/web/app/console/events-view.tsx` | Drop the internal capture-path chip from the default row (kept in the Evidence panel); empty cost reads "—" not "·"; footer rollup says "N of M failed verification". |
| `apps/web/app/console/monitor/approvals/page.tsx` | Lead with "N actions waiting · oldest X ago". |
| `apps/web/app/console/governance/rules/page.tsx` | Constrain the list to max-w-[1100px] so rows do not float across the canvas (pulls the toggle/menu back beside the row); surface "N fired this week" more prominently. |
| `apps/web/app/console/reversibility/page.tsx` | Lead with the coverage stat + action-space taxonomy (the "what can I undo" answer); move recent reversals below as proof. |
| `docs/internal/ONBOARDING.md` | Rewrite the console-structure / Overview / area sections to the new rail grouping, labels, and the Integrity page. |
| `README.md` | "Monitor → Approvals" → "Observe → Approvals"; public-key/export now described on Recover → Integrity. |

Untouched by design: every route and API endpoint, hashing/verification, the
export/Sheet logic itself, and marketing files. The Events-toolbar Export button
stays; Integrity is its named home.

# Settings polish — brand marks + populated General/Appearance + crisper copy

Presentation only; no routes, endpoints, or behavior changed. Lifts the settings
surfaces from sparse-and-grey to the Vercel/Supabase marketplace standard: real
colored product logos on white app-icon tiles, denser and more useful General and
Appearance pages, and copy that drops the placeholder/AI-slop phrasing.

## Created

| File | Reason |
| --- | --- |
| `apps/web/app/console/settings/brand-marks.tsx` | `BrandMark` + `BRAND` registry: real colored product logos (Simple Icons) on a crisp white app-icon tile, with brand-tinted lettered fallbacks for the brands Simple Icons does not ship (Twilio, SendGrid, Salesforce, AWS, OpenAI) so the catalog never shows a grey blank or broken image. Shared by Connectors and Connect. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/console/settings/connectors/page.tsx` | Cards use `BrandMark` (colored logos, white tiles) instead of the grey monochrome `Mark`; name promoted to its own line under the mark; available connectors drop the awkward "Not connected" label (rely on the Connect button); "Soon" rendered as a quiet pill; drawer headers reuse `BrandMark`. Removed the unused `hostOf` helper. |
| `apps/web/app/console/settings/page.tsx` (General) | Replace the near-empty page with a populated Workspace card (name input + Environment chip + a real Save footer) and an Identifiers card exposing copyable Account ID and Workspace ID — the data buyers actually reference. |
| `apps/web/app/console/settings/appearance/page.tsx` | Replace the lone theme toggle with a System / Light / Dark picker, each a card with a small chrome preview and a selected-state accent ring + check. |
| `apps/web/app/console/settings/connect/connect-tabs.tsx` | Gateway provider chips render colored brand logos with proper labels (OpenAI/Anthropic/n8n), wrap instead of overflowing; the arrive-step link reads "Open the activity feed" (was the stale "Monitor → Events"). |
| `apps/web/app/console/settings/connect/connect-quickstart.tsx` | Provider logos accept a brand `color`; replace the placeholder-grade "Connected. First gateway request received" / "Waiting for first request…" with "Live · receiving traffic" / "Listening for your first request…". |

# Intent drift

A new semantic rule condition: how far does an action stray from the session's
declared goal? It absorbs the one feature AgentRein leads on into warg's existing
first-match-wins engine with zero new pillars, no new nav, and no new section.
Configured in Govern → Rules; observed in the Evidence panel decision block and
the Observe → Activity run view. OFF BY DEFAULT, fully fail-open, and lazy: the
LLM judge is never called unless an enabled rule uses `intent_drift`, so there is
zero added latency or cost otherwise. No event schema, hashing, or canonicalization
change — intent rides session metadata, score/reason ride `metadata.decision`. 49
core + 86 web tests green.

## Created

| File | Reason |
| --- | --- |
| `apps/web/lib/intent-drift.ts` | The ONE place warg reads meaning: `scoreDrift(intent, action)` (single cheap judge via the existing provider-key decrypt path, hard 1.5s timeout, cache by (session, action fingerprint), null on any failure), `deriveIntent` (one-line goal summary), and `resolveSessionIntent` (header > SDK option > derivation, stored once per session). Never logs the key, prompt, or response. |
| `apps/web/app/api/session-intent/route.ts` | GET the stored session goal (account_id + session_id) for the Evidence panel "Goal:" line. |
| `apps/web/test/intent-drift.test.ts` | Laziness (scoreDrift + resolveSessionIntent never called without an enabled drift rule, asserted via spies), high-drift hold + score/reason in the trace, judge null → fail-open allow, absent intent → no match, resolution order (header > SDK > derive), and scoreDrift cache (judge once) + timeout + parse-failure. |
| `supabase/migrations/20260626000000_session_intent.sql` | `session_intent` table (account_id + session_id → intent), session metadata only; NOT an event field. |

## Modified

| File | Reason |
| --- | --- |
| `packages/core/src/policy.ts` | `INTENT_DRIFT_FIELD`; `PolicyEvalContext.intentDrift` (numeric, fail-open when absent); `conditionMatches` handles `intent_drift` with the existing numeric operators; `DecisionTrace.drift` carries score + reason. |
| `packages/core/src/track.ts` | `TrackOptions.intent` — declare the session goal once; sent to the server as the `x-warg-intent` header. |
| `packages/core/src/transport.ts` | Optional `headers` on the transport so the SDK can carry `x-warg-intent` on ingest (additive; never overrides content-type/auth). |
| `apps/web/lib/gateway-shared.ts` | `decide` accepts a per-call `driftOf`; `resolveDecision` accepts `{ sessionId, intentHint, deriveMessages }` and, ONLY when an enabled rule uses `intent_drift`, resolves the session intent and scores each call lazily, then records the governing call's score/reason in `trace.drift`. `rulesUseIntentDrift` is the once-per-evaluation laziness gate. scoreDrift is reached through the module namespace so tests can assert it is never called. |
| `apps/web/lib/gateway.ts` | Pass `sessionId`, the `x-warg-intent` header, and the request's first system/user message (for best-effort derivation) into `resolveDecision`. |
| `apps/web/app/api/mcp/[slug]/route.ts` | Pass `sessionId` + the `x-warg-intent` header into `resolveDecision` (MCP has no messages to derive from). |
| `apps/web/app/api/events/route.ts` | Store the SDK-declared `x-warg-intent` as the session intent on ingest (first write wins, best-effort, never blocks ingest). |
| `apps/web/lib/store.ts` | `getSessionIntent`/`saveSessionIntent` (Supabase `session_intent` table + dev file store), first-write-wins. |
| `apps/web/app/console/governance/rules/rule-drawer.tsx` | `intent_drift` selectable as a condition field, the "Hold actions that drift from the session goal" one-click template, and the 0..1 explainer. |
| `apps/web/app/console/governance/rules/shared.tsx` | `INTENT_DRIFT_FIELD`; render the condition as "intent drift > 0.7". |
| `apps/web/app/console/evidence-panel.tsx` | Decision block shows the drift hold in plain English ("Held for review. This action drifted from the session goal (0.82): ..."); a Drift trace row; and a "Goal: <intent>" line at the top of the run view (omitted when no intent). |
| `supabase/schema.sql` | Canonical copy of the `session_intent` table. |
| `apps/web/pages/docs/policies.mdx` | "Match on intent drift" section: the condition, the suggested template, and the honest note (LLM judge, best-effort/advisory, optional, off by default, fail-open, never logs key/prompt/response). |
| `README.md` | Capability table Intercept row notes intent-drift matching. |

Untouched by design: canonicalization/hashing, `append_batch`, the integrity
verifier, the executor layer, the doors' forwarding/streaming, projection
internals, marketing files. No event schema or hashing change; intent is session
metadata and score/reason ride `metadata.decision`.

# Settings polish III — real logos, collapsible rail, denser settings

Console presentation only. No endpoint, schema, or behavior change.

## Created

| File | Reason |
| --- | --- |
| `apps/web/app/console/settings/brand-logos.tsx` | Official full-color product logos (OpenAI, Slack, Salesforce, Twilio, SendGrid, AWS) sourced from each brand's own SVG, so cited external services render their real mark instead of a lettered tile. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/console/settings/brand-marks.tsx` | BrandMark now prefers an official multi-color `logo` over the single-color Simple Icon; removed every lettered fallback for a cited brand. Tile inherits brand color so the monochrome OpenAI mark stays legible. |
| `apps/web/app/console/settings/connect/connect-quickstart.tsx` | WaitingIndicator redesigned: dropped the green fill box and the animated ping dot for a calm neutral row with a small state dot and a quiet "Live" tag. OpenAI provider chip now uses the real OpenAI logo (currentColor so it reads in dark mode). |
| `apps/web/app/console/settings/connect/connect-tabs.tsx` | OpenAI provider chip inherits text color instead of forcing brand black, so the mark is visible on dark chips. |
| `apps/web/components/sidebar-pref.tsx` | Default rail mode set to `expanded` (no regression); added a persisted `reduceMotion` preference applied via `data-reduce-motion` on the root. |
| `apps/web/app/console/layout.tsx` | Rail honors the sidebar mode: expanded, expand-on-hover (floating labeled overlay), or collapsed icon rail with tooltips and a count dot on Approvals. Added a foot toggle that flips expanded ⇄ hover. |
| `apps/web/app/console/settings/appearance/page.tsx` | Added a functional Sidebar behavior section (Expanded / Expand on hover / Collapsed with previews) and a working Reduce-motion toggle. |
| `apps/web/app/console/settings/page.tsx` | Added a Danger zone with a typed-confirmation Delete-workspace dialog. |
| `apps/web/components/workspace-provider.tsx` | Added `remove(id)` that detaches a workspace from the console (re-seeds if it was the last); recorded evidence is untouched. |
| `apps/web/lib/workspace.ts` | `WorkspaceContextValue` gains `remove`. |
| `apps/web/app/globals.css` | Honors `data-reduce-motion="true"` with the same treatment as the OS prefers-reduced-motion block. |

# Settings polish IV — card elevation, real Security, frameworks placement

Console presentation only. Grounded in how Stripe/Vercel/Linear treat dashboard
surfaces (soft close-range card shadow, near-invisible borders, status-first
security) rather than "elevation without shadows," which left white cards reading
as one flat grey field.

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/globals.css` | Added `--shadow-card` / `--shadow-card-hover` elevation tokens (light + dark) so a white card lifts off the canvas instead of looking grey. |
| `apps/web/tailwind.config.ts` | Exposed the tokens as `shadow-card` / `shadow-card-hover`. |
| `apps/web/app/console/settings/ui.tsx` | SettingsCard and Section now carry `shadow-card`; CardFooter dropped its grey `bg-muted/30` tint for a clean hairline-topped footer on the card surface. |
| `apps/web/app/console/settings/page.tsx` | Danger-zone card gets the same elevation. |
| `apps/web/app/console/settings/security/page.tsx` | Rebuilt Access as a status-first list (API-key state + always-on tamper-evident chain with a link to Integrity); removed the fake disabled "managed by owner" toggle. |
| `apps/web/app/console/settings/connect/connect-tabs.tsx` | Dropped n8n as an offered provider (not advertised on the site); added a "Works with your stack" strip reusing the landing-page framework marks; elevated the MCP server card; removed the dead lettered provider fallback. |
| `apps/web/app/console/settings/connect/connect-quickstart.tsx` | `Provider` narrowed to openai/anthropic; removed the n8n snippet and logo entry. |

# Phase 8: The Run object (Observe)

The run is promoted from a render-time grouping in the browser to a first-class,
queryable OBSERVE entity — listable, filterable, and linkable on its own URL —
without becoming a second source of truth. A run is DERIVED from the event chain
(never a stored row); integrity is always recomputed from the per-event verify
verdicts, never a stored flag. The only persisted run-scoped datum is the
already-existing `session_intent`, read here.

## Created

| File | Reason |
| --- | --- |
| `apps/web/lib/run.ts` | The single canonical run read-model: `deriveRun` / `deriveRuns` (pure, no fetch) lift the session-id + agent/window-fallback grouping, status/count/cost rollups, and the verify-verdict integrity rollup out of `runs.tsx`; exports `Run`, `RunSummary`, and `toRunSummary`. |
| `apps/web/app/api/runs/route.ts` | `GET /api/runs` — account-scoped run LIST, derived on read; newest-first, status + agent filters, `started_at` cursor pagination; summaries only (no per-event payloads). |
| `apps/web/app/api/runs/[id]/route.ts` | `GET /api/runs/[id]` — one run: its summary + ordered events + recomputed verify verdicts; handles the synthetic `f:<agent>:<bucket>` fallback id; 404 for another account's session (no cross-account leak). |
| `apps/web/app/console/monitor/runs/page.tsx` | Monitor ▸ Runs: the run-level list (agent, started, duration, action/approval/undo counts, cost, integrity, status), each row linking to its own run page; status filter + cursor "Load more". |
| `apps/web/app/console/monitor/runs/[id]/page.tsx` | The per-run page: fetches `/api/runs/[id]` and reuses the existing run timeline, causal graph, and Evidence panel; shows the Goal line from intent when present. |
| `apps/web/test/run-model.test.ts` | Tests for `deriveRun`/`deriveRuns` (grouping, fallback, status, counts/cost, intent + integrity merge, purity) and `/api/runs` (pagination/cursor, agent + status filters, account scoping, single run with verdicts, a session-less legacy run via the fallback). |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/console/runs.tsx` | Removed the local `Run` interface and the lifted grouping/ordering/integrity logic; now imports them from `lib/run` (re-exporting `buildRuns`/`Run` for existing callers). Field names aligned to the canonical model; `RunTimeline` gains an optional `intent` Goal line; `RunsList` gains an optional per-row deep link. |
| `apps/web/app/console/types.ts` | Re-exports the canonical `Run` / `RunSummary` / `RunStatus` / `RunIntegrity` types from `lib/run` (single definition). |
| `apps/web/app/console/events-view.tsx` | "By run" view uses the canonical run fields and deep-links each run to its `/console/monitor/runs/[id]` page. |
| `apps/web/app/console/monitor/agents/[agentId]/agent-detail.tsx` | Uses the canonical run field names (no behaviour change). |
| `apps/web/app/console/layout.tsx` | Adds the Runs rail item under Monitor (always-labeled, no bare icon). |
| `README.md` | Monitor pillar row notes runs as a queryable entity (`/api/runs`). |
| `apps/web/pages/docs/concepts.mdx` | Observe section documents runs as a derived, queryable, linkable entity. |
| `docs/internal/ARCHITECTURE.md` | Marks the Run-object phase done and corrects the stale phase list. |
| `CHANGES.md` | This section. |

# Phase 9: Connector platform + breadth

The compensation executor is generalized from a hardcoded per-service switch
into a declarative Connector descriptor + registry. A connector declares what it
captures, where it routes approvals, and crucially what it can reverse; the
executor resolves an inverse THROUGH the registry instead of a switch. Stripe
becomes the first registered connector (behaviour unchanged, just moved); GitHub,
Shopify, and Postgres ship alongside it. Postgres is transactional and REFUSES to
act without a confirmed captured prior state. The console catalog derives its
capability labels from the descriptors (honest by construction; roadmap cards say
only "Coming soon"), and MCP remains the universal connector. No event schema,
hashing, or verifier change — connectors act AFTER governance. Google is deferred
(OAuth verification tax).

## Created

| File | Reason |
| --- | --- |
| `apps/web/lib/connectors/types.ts` | The Connector platform contract: `Connector` descriptor (id, category, capabilities, actions, credentialKeys, apiBaseEnv, perform), a PURE `inverse(ctx, priorState)` returning a `CompensationPlan` / `InverseDecline` / null, `ConnectorRuntime`, and the `SqlRunner`/`SqlStatement` shapes for Postgres. |
| `apps/web/lib/connectors/registry.ts` | The single registry of native connectors (Stripe, GitHub, Shopify, Postgres); `connectorForAction` / `resolveInverse` (first match wins) replace the hardcoded switch. |
| `apps/web/lib/connectors/executor.ts` | Turns any descriptor into a `CompensationExecutor`: builds the inverse from ctx + captured prior state, performs a plan, maps a decline to honest recorded mode (executed:false, no error), and never guesses. |
| `apps/web/lib/connectors/http.ts` | Shared declarative HTTP performer for REST connectors (Stripe/GitHub/Shopify): clean timeout, idempotency header, response→`CompensationResult` mapping; credentials live only in the caller's headers, never logged. |
| `apps/web/lib/connectors/stripe.ts` | Stripe connector descriptor — the old executor logic moved verbatim onto the descriptor (refund, cancel subscription, balance debit for reversing a refund), Idempotency-Key on every call. |
| `apps/web/lib/connectors/github.ts` | GitHub connector: clean inverses (close a PR/issue it opened, delete a ref it created) with the customer's token; naturally idempotent. |
| `apps/web/lib/connectors/shopify.ts` | Shopify connector: refund an order, restock inventory by the original quantity; acts against the customer's own shop domain with their Admin API token. |
| `apps/web/lib/connectors/postgres.ts` | Postgres connector — the careful one: restore/reinsert/delete a row inside a transaction from captured prior state; validates identifiers, binds values as positional params, and REFUSES (recorded) when no prior state was captured. |
| `apps/web/lib/connectors/postgres-runtime.ts` | Host-wired transactional `SqlRunner` factory so the connector imports no DB driver; records honestly until a runner is installed and `WARG_POSTGRES_URL` is set. |
| `apps/web/lib/connectors/credentials.ts` | Resolves the customer's OWN declared credential keys from their connector config (never a hardcoded warg key; missing keys surface as `missing`); resolves the effective API base from the sandbox `apiBaseEnv` override else the default. |
| `apps/web/lib/connectors/catalog.ts` | Presentational catalog: native cards derive labels from real descriptors, the universal MCP card, and ~14 honest "Coming soon" cards (real logos, no fake capability); single honest label vocabulary. |
| `apps/web/test/connectors.test.ts` | 24 tests: registry resolution + Stripe parity, GitHub/Shopify/Postgres inverses, Postgres refusing without prior state and rejecting bad identifiers, executor decline→recorded, transactional runner, honest catalog labels, and credential resolution reading customer config only. |
| `apps/web/pages/docs/connectors.mdx` | New Connectors doc: capability labels, the native connectors, Postgres safety, MCP-as-universal, customer-credentials model, and how to add a connector. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/lib/executors/registry.ts` | The per-account registry now assembles native connectors from `CONNECTORS` (decrypt the customer's blob, resolve declared keys, wire the Postgres runner) and `executionModeFor`/`executionModesFor` report each connector id as an executor kind; matching order extended to webhook → MCP → native connectors. |
| `apps/web/lib/executors/stripe.ts` | Reduced to a thin adapter over the Stripe connector descriptor (`buildStripeExecutor` + `stripeSupports`) so the registry and existing tests are unchanged; the acting logic now lives on the platform. |
| `apps/web/app/api/connectors/route.ts` | Save shapes for the new providers (github/shopify/postgres) as a discriminated union; each persists only its own declared keys (single key for Stripe, JSON map otherwise) with a non-secret hint (token last-4, shop domain, DB host). |
| `apps/web/app/console/settings/connectors/page.tsx` | Catalog-driven Connectors page: honest capability chips from the descriptors, a universal MCP card, native connect drawers (GitHub/Shopify/Postgres) generated from `credentialKeys`, the four executing connectors first, and roadmap cards that do not pretend to execute; credential inputs disable autofill/spellcheck. |
| `apps/web/app/console/settings/brand-marks.tsx` | Real logo marks added for the new catalog companies (GitLab, Jira, Airtable, Intercom, MongoDB, Datadog). |
| `apps/web/app/console/evidence-panel.tsx` | `ExecutionMode` + confirm copy extended with the honest `via GitHub` / `via Shopify` / `via Postgres` (transactional restore) labels. |
| `apps/web/app/console/reversibility/rev-bits.tsx` | `ExecutionMode` + `MODE_LABEL` extended with the new connector labels; the reversal `executor` type widened to the shared mode union. |
| `apps/web/pages/docs/reversibility.mdx` | Executor table row 4 generalized from "Stripe ships first" to the native connector registry; honest label list and the "Native connectors" subsection now point to the Connectors doc. |
| `apps/web/pages/docs/_meta.ts` | Connectors added to the docs sidebar under Reversibility. |
| `README.md` | New "connector platform" framing under Reversibility (native connectors + breadth, MCP-as-universal, honest catalog, customer credentials); `lib/connectors` added to the repo layout. |
| `docs/internal/ARCHITECTURE.md` | Connector-platform phase recorded as done; the executor "arm" description generalized to the connector registry; remaining phases renumbered. |
| `CHANGES.md` | This section. |

## Untouched by design

The event schema, `HASHABLE_EVENT_KEYS`, canonicalization, `append_batch`, the
verifier, the policy engine, and the gateway are all unchanged: connectors act
AFTER governance and never touch the integrity contract. The SDK/webhook/MCP
executor arms keep their behaviour and matching precedence. No new migrations —
connector credentials reuse the existing encrypted `connector_credentials`
store. Google connectors (OAuth verification tax) are intentionally deferred.

# Phase 10: One-click OAuth connect (via Nango) + API-key fallback

Connectors gain a one-click "Connect" flow: clicking it redirects straight to the
provider's consent screen and, on return, the connector is connected — no token
paste, no interstitial. warg uses Nango (self-hosted, so the customer's OAuth
tokens stay in warg's own infrastructure) as the unified OAuth layer; warg keeps
the descriptor and the credential-resolution contract. The two are orthogonal:
descriptor = WHAT a connector reverses, Nango = HOW it authenticates. OAuth and
paste both end as the SAME encrypted credentialKeys in the SAME per-account
config, so `resolveCredentials` and the execute path are unchanged and cannot
tell a granted token from a pasted one. This is an AUTH layer only — the
inverse/compensation logic, executor resolution, event chain, hashing, and
verifier are untouched.

## Created

| File | Reason |
| --- | --- |
| `apps/web/lib/connectors/nango.ts` | The Nango OAuth wrapper (no SDK — direct REST, dependency-free): `isNangoConfigured`, `isOAuthConnector`, `connectionIdFor`, `buildConnectUrl` (the browser-facing connect URL that 302s straight to the provider), `getNangoConnection` (server-to-server token read with the secret key), and the PURE `mapConnectionToConfig` (token → the connector's credentialKeys + the descriptor's optional normalize). No token logging. |
| `apps/web/app/api/connectors/[id]/connect/route.ts` | `GET …/connect` — for an oauth2 connector (Nango configured) 302-redirects STRAIGHT to the provider consent screen; otherwise (api_key, or Nango unconfigured) redirects to the catalog's API-key paste path (`?connect=<id>`). Reads/writes no secret. |
| `apps/web/app/api/connectors/[id]/callback/route.ts` | `GET …/callback` — reads the token from Nango, maps it onto the connector's credentialKeys, validates via the unchanged `resolveCredentials`, encrypts with the existing `encryptSecret`, and saves into the same connector config; redirects to `?connected=<id>` (never a token in the URL) or a non-sensitive `?error=<code>`. |
| `apps/web/test/connectors-oauth.test.ts` | 12 tests: descriptor auth parses + api_key parity; `/connect` 302s oauth2 straight to Nango (not a warg page) and returns the key path for api_key / unconfigured; `/callback` maps token→credentialKeys→encrypted config and resolveCredentials reads it identically to a paste (the "can't tell the difference" test); unconfigured fallback writes nothing; tokens never appear in a URL or log; pure mapping + shopify subdomain normalize. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/lib/connectors/types.ts` | Added the optional, additive `ConnectorAuth` block (`kind: oauth2 \| api_key`, `provider`, `scopes`, `tokenMapping` onto existing credentialKeys, optional pure `normalize`) and `Connector.auth?`. api_key connectors are unaffected when it is omitted. |
| `apps/web/lib/connectors/github.ts` | GitHub gains `auth: oauth2` (provider `github`, scope `repo`, `token` ← `credentials.access_token`). perform/inverse unchanged. |
| `apps/web/lib/connectors/shopify.ts` | Shopify gains `auth: oauth2` (`access_token` ← `credentials.access_token`, `shop` ← `connection_config.subdomain`, normalized to a full `.myshopify.com` domain). perform/inverse unchanged. |
| `apps/web/lib/connectors/catalog.ts` | `CatalogCard` gains an `oauth` flag, set from the descriptor's auth kind, so the UI can render the one-click button without importing server code. |
| `apps/web/app/console/settings/connectors/page.tsx` | OAuth cards show a single **Connect** button that navigates to the connect route (direct redirect), a *Use API key* fallback, and a **Connected/Disconnect** state via a small manage drawer (disconnect is confirmed there, not immediate). Handles the `?connected` / `?error` / `?connect` return params with an `aria-live` notice, then cleans the URL. |
| `.env.example` | Documented the optional `NANGO_SECRET_KEY` / `NANGO_HOST` / `NANGO_PUBLIC_KEY` and the graceful api-key fallback when they are unset. |
| `apps/web/pages/docs/connectors.mdx` | New "Connect via OAuth (one-click)" section: the flow, the Nango setup, where tokens live, and the API-key fallback. |
| `README.md` | Connector-platform section notes one-click OAuth connect via self-hosted Nango and the indistinguishable-from-paste credential model. |
| `docs/internal/ARCHITECTURE.md` | Recorded the OAuth-connect phase; remaining phases renumbered. |
| `CHANGES.md` | This section. |

## Untouched by design

The inverse/compensation logic, the executor registry resolution, the event
schema, hashing, and the verifier are all unchanged — this is an auth layer that
runs before any acting. `resolveCredentials` is byte-for-byte the same contract;
there is no second credential store. No new migrations (OAuth writes the existing
`connector_credentials` blob). Google connectors stay deferred; Postgres stays
api_key (a connection string, not OAuth).

# Phase 11: Switch the OAuth layer from Nango to Composio

Nango retired the public-key + `/oauth/connect` direct-redirect flow Phase 10
relied on (it now requires a frontend SDK Connect Session, which would force a warg
interstitial). We swap the unified OAuth layer to **Composio** — agent-native, with
first-class support for the agent frameworks warg already tracks (LangChain, CrewAI,
AutoGen, LlamaIndex). The connect contract is unchanged: a single **Connect** button
302-redirects STRAIGHT to the provider consent screen and comes back connected, with
graceful API-key fallback. The descriptor, `resolveCredentials`, the encrypted
per-account store, and every reversal path are untouched — only HOW a connector
authenticates moved. Each warg account maps to its own Composio `user_id` (entity),
so customers' tokens never mix; Composio holds and refreshes the OAuth tokens.

## Created

| File | Reason |
| --- | --- |
| `apps/web/lib/connectors/composio.ts` | The Composio OAuth wrapper (no SDK — direct REST, dependency-free): `isComposioConfigured`, `isOAuthConnector`, `authConfigIdFor`/`isConnectableViaComposio` (per-app auth config id from env), `userIdFor` (per-account isolation), `initiateConnection` (POST `/api/v3/connected_accounts/link` → the provider consent `redirect_url`), `getConnection` (server-to-server read of the account's connected account), and the PURE `mapConnectionToConfig` (granted fields → the connector's credentialKeys + optional normalize). No token logging. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/lib/connectors/types.ts` | `ConnectorAuth` now carries `composioApp` (Composio app/toolkit slug) in place of the Nango `provider`; `tokenMapping` maps credentialKeys ← a field on Composio's granted connection. Still additive/optional; api_key connectors unaffected. |
| `apps/web/lib/connectors/github.ts` | `auth.composioApp: "github"`; `token` ← `access_token`. perform/inverse unchanged. |
| `apps/web/lib/connectors/shopify.ts` | `auth.composioApp: "shopify"`; `access_token` ← `access_token`, `shop` ← `shop`, normalized to a full `.myshopify.com` domain. perform/inverse unchanged. |
| `apps/web/app/api/connectors/[id]/connect/route.ts` | Now calls `initiateConnection` and 302-redirects to the URL Composio returns (the provider consent screen). api_key, or Composio unconfigured / no auth config id, or a failed initiate → the catalog API-key paste path (`?connect=<id>`), never a dead end. |
| `apps/web/app/api/connectors/[id]/callback/route.ts` | Reads the granted connection from Composio (scoped to the account's `user_id`), maps it onto credentialKeys, validates via the unchanged `resolveCredentials`, encrypts with the existing `encryptSecret`, and saves into the same connector config. `?connected=<id>` on success (no token in the URL), non-sensitive `?error=<code>` otherwise. |
| `apps/web/test/connectors-oauth.test.ts` | Rewritten for Composio (13 tests): auth block parses + api_key parity; `/connect` 302s straight to the Composio-returned consent URL and returns the key path for api_key / unconfigured; `/callback` maps connection→credentialKeys→encrypted config read identically to a paste; **per-account isolation** (account B never resolves account A's token); unconfigured fallback writes nothing; tokens never appear in a URL or log; pure mapping + shopify domain normalize. |
| `apps/web/app/console/settings/connectors/page.tsx` | Manage-drawer copy now credits Composio (holds/refreshes the token) rather than Nango. UI flow unchanged. |
| `.env.example` / `.env` | Replaced the `NANGO_*` block with `COMPOSIO_API_KEY`, optional `COMPOSIO_BASE_URL`, and the per-app `COMPOSIO_GITHUB_AUTH_CONFIG_ID` / `COMPOSIO_SHOPIFY_AUTH_CONFIG_ID`; graceful api-key fallback when unset. |
| `apps/web/lib/connectors/nango.ts` | Removed — superseded by `composio.ts`. |
| `apps/web/pages/docs/connectors.mdx` | "Connect via OAuth" section rewritten for Composio: the flow, Composio setup (API key + per-app auth config id), per-account isolation, and an explicit **where tokens live by connector type** note (oauth2 → Composio + warg's encrypted copy; api_key/Postgres → warg's encrypted store only). |
| `README.md` | One-click connect now via Composio (agent-native), tokens held/refreshed per account. |
| `docs/internal/ARCHITECTURE.md` | Phase 10 entry rewritten from Nango to Composio (composioApp, per-account `user_id`, connection link flow). |
| `CHANGES.md` | This section. |

## Untouched by design

Same as Phase 10: inverse/compensation logic, executor resolution, event schema,
hashing, and the verifier are unchanged. `resolveCredentials` and the encrypted
`connector_credentials` store are byte-for-byte the same; no second credential
store, no new migration. Google deferred; Postgres and Stripe stay api_key.

# Phase 12: World-class Settings + Connect surface

A cosmetic + IA + micro-interaction pass to bring Settings and Connect to a
Stripe/Linear/Resend/Vercel bar. Elevation is now the 1px hairline border only
(no card shadows); a single, consistent type scale (11/13/14/19); 44px dense
rows; two radii (8px controls, 10px cards/lists); one accent (#5B5BD6) reserved
for the active selector, focus rings, primary buttons, and links. Motion is
centralized on `--ease-out` (140ms taps, scale-on-press, 180ms sliding selector,
160ms reveal, staggered list-enter) and respects `prefers-reduced-motion`. No
connector logic, executor, event-chain, or auth/credential-resolution change; key
injection reuses the key the page already holds (no new endpoint).

## Modified

| File | Reason |
| --- | --- |
| `apps/web/tailwind.config.ts` | Added the `xl: 10px` radius (cards/lists/code) so the surface uses exactly two radii (8px controls, 10px containers); removed the now-unused `boxShadow.card`/`card-hover` utilities. |
| `apps/web/app/globals.css` | Deleted the unused `--shadow-card`/`--shadow-card-hover` tokens (elevation = hairline border; the drawer keeps its own scoped `shadow-xl`). Added centralized micro-interaction primitives: `.ui-tap` (140ms color transition on `--ease-out`), `.ui-press` (adds scale(0.97) on `:active`, gated to no-preference), `.ui-row-in` (staggered fade+rise list enter, 40ms steps), and `.ui-reveal` (160ms height+opacity). Skeleton pulse tuned to 1.2s linear opacity (not a moving gradient). All transform/position motion drops under `prefers-reduced-motion`. |
| `apps/web/app/console/settings/ui.tsx` | The shared primitives, rebuilt: page title 19/600 (-0.02em); section titles 14/500; body/rows 13; meta/labels/chips 11. `StateRow` + `CardFooter` 52→44px; cards/lists `rounded-xl` with no shadow. New `CodeBlock` (filename tab header, right-aligned copy with inline "Copied" + icon cross-fade, two-tone JetBrains-Mono highlight at 13px/1.6, hairline border). New `SegmentedControl` (sliding accent pill, transform+width 180ms `--ease-out`), `PrimaryButton` (scale-on-press), and `Stagger` (capped list-enter). `StatusDot` defaults to 6px. |
| `apps/web/app/console/settings/connect/connect-tabs.tsx` | Path selector (Gateway · MCP · SDK) and the Provider toggle now use the sliding `SegmentedControl`. Removed the dropdown drop-shadow (hairline only); MCP list/skeleton, drawer inputs, and buttons normalized to the 8/10 radii, 13px type, `ui-tap`/`ui-press`, and hover-gated states. Added the server-only scope note under the workspace key. |
| `apps/web/app/console/settings/connect/connect-quickstart.tsx` | Removed the waiting-indicator shadow; key field, provider-key field, and icon buttons normalized to 13px/8px radii, `ui-tap`/`ui-press`, hover-gated. |
| `apps/web/app/console/settings/connectors/page.tsx` | Part D connected state: each connected card shows a 6px verified dot, the connected account identity (mono), a "connected <relative-time>" line (mono, reads the existing `updated_at`), and a quiet right-aligned **Manage** — OAuth gets a small Reconnect / Disconnect menu with inline confirm (no modal); credential connectors get Configure. Removed the OAuth manage drawer (superseded). Cards stagger in. Type/radii/shadow normalized throughout the drawers. |
| `apps/web/app/console/settings/api-keys.tsx` | Active keys stagger in; loading renders a skeleton matched to the 44px row (zero layout shift) instead of a text line; primary button scale-on-press; revoke button hover-gated. |
| `apps/web/app/console/settings/security/redaction-section.tsx` | Loading states render row-shaped skeletons (44px, same columns) instead of a lone bar; type/radii normalized. |
| `apps/web/app/console/settings/security/page.tsx` | Link/type normalized to the scale. |
| `apps/web/app/console/settings/appearance/page.tsx` | Type/radii normalized; replaced a `transition: all` on the rail mock with an explicit `transition-[width]` on `--ease-out`. |
| `apps/web/app/console/settings/page.tsx` | Danger-zone card de-shadowed; dialog title to 14px; primary/destructive buttons scale-on-press; type/radii normalized. |
| `apps/web/app/console/settings/copy.tsx` | Field radius/type to 8px/13px; copy confirm shortened to ~1s. |
| `CHANGES.md` | This section. |

## Notes

The segmented control's active pill and its segment buttons use a 6px inner
radius nested inside the 8px container (8px − 2px inset) — the correct Linear/
Stripe nesting, the one intentional exception to the 8/10 rule. The drawer
(`components/ui/sheet.tsx`) keeps its scoped `shadow-xl`, the single permitted
drop shadow. No logic/API/credential/executor/event-chain files were touched.

# Phase 13: Settings & Activation surface (re-architecture + polish)

Connect stops being a settings form and becomes a focused, centered, single-column
LIVE activation flow (Stripe/Clerk onboarding): the path selector drives a step
flow whose nodes check off as their EXISTING signals arrive — provider key saved,
server registered, and the first governed request landing (polled live via the
existing first-event endpoint), which settles into a green "received" state with a
"View in activity" deep link. IA is disambiguated (inbound "Connect agents" vs
outbound "Outbound connectors", each subtitled by direction); the universal MCP
card earns a real primary action; connector icons share one uniform 32px hairline
frame; and the 48px toolbar now names the current section. No backend, credential,
connector, or executor logic changed — Connect's live state only consumes signals
the page already had, and no new endpoint was added.

## Created

| File | Reason |
| --- | --- |
| `apps/web/app/console/settings/context-bar.tsx` | Client `SettingsContextBar` for the 48px toolbar: longest-prefix maps the current pathname to its section label ("Connect agents", "Outbound connectors", "Security", …) so the title persists on scroll across every tab instead of a generic "Settings". |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/console/settings/ui.tsx` | Added the `StepFlow`/`FlowStep` activation primitives — a subtle vertical connector rule with small nodes that fill to a green check as a step completes (no big numbered circles). `CodeBlock` gains an optional `highlight` prop that wraps the injected key in a faint `bg-accent/[0.08]` inline mark (clipboard copy stays the raw code), and its body now wraps long lines (`whitespace-pre-wrap`, `overflow-wrap:anywhere`) so a long URL/key never forces a horizontal scrollbar. `ScaffoldSection` density tightened (40→32px section padding) with a min-width-0 1/3·2/3 grid. |
| `apps/web/app/console/settings/connect/connect-tabs.tsx` | Re-architected Connect into a centered single column (`max-w-[680px]`), folding the left description canyon into the page header ("Connect agents", inbound subtitle). Gateway/MCP/SDK each render a live `StepFlow`: step 1 checks off once a provider+client are chosen, step 2 once the provider key is saved (or a server registered), step 3 once warg sees the first request/tool-call/action. The injected key is highlighted in every snippet. Reads `initialDoor` so `?path=mcp` deep-links the MCP path. Segmented control, provider toggle, client picker, and framework marks preserved. |
| `apps/web/app/console/settings/connect/connect-quickstart.tsx` | `WaitingIndicator` lifts its received signal via `onReceived` (drives the step tick), shows a pulsing accent dot while listening, and settles (160ms `ui-settle`) into a green check the moment the first request lands. New `WorkspaceKeyReference` separates the warg key (theirs to USE — reveal/copy + "Manage in API keys" link, no rotate widget) from the provider key (the save field), so the two credential concepts no longer blur. `ProviderKeyField` lifts its saved state via `onSavedChange`. |
| `apps/web/app/console/settings/connect/page.tsx` | Reads `?path=` (server-side) and passes a validated `initialDoor` to the flow; exports the `Door` type. |
| `apps/web/app/globals.css` | Added the `.ui-settle` completion beat (160ms `--ease-out` rise+soft-scale; reduced motion keeps the fade only) — the quiet activation peak when the first request arrives. |
| `apps/web/app/console/layout.tsx` | Renamed the Workspace nav for direction clarity: "Connect" → "Connect agents" (inbound), "Connectors" → "Outbound connectors" (outbound). Routes unchanged. |
| `apps/web/app/console/settings/layout.tsx` | The toolbar renders `SettingsContextBar` (current section) instead of a static "Settings". |
| `apps/web/app/console/settings/connectors/page.tsx` | Header renamed to "Outbound connectors" with an explicit outbound subtitle. The universal MCP card earns a real primary action ("Set up MCP server →" → `connect?path=mcp`) plus a "How it works" link, so the hero card is no longer inert. Every connector icon now uses the uniform 32px `card` frame (8px radius, hairline, no shadow). |
| `apps/web/app/console/settings/brand-marks.tsx` | `BrandMark` gains a `card` size: an identical 32px hairline square (8px radius, no shadow, 16px glyph) so the catalog grid reads as one calm system. The white app-icon tile is retained for drawer use (`sm`/`md`). |
| `CHANGES.md` | This section. |

## Notes

Interpretation calls: outbound was named "Outbound connectors" (rather than the
bare "Actions") to keep the established "connectors" vocabulary while making the
direction explicit. Connector card icons share a uniform hairline frame and optical
size but keep each brand's color (forcing the multi-color official logos to
monochrome renders them illegible); this still removes the prior drop shadow, so it
is a net move toward DESIGN.md. Step 1 of the Gateway flow reads as complete on load
because a provider+client are always pre-selected — a valid selection — matching
"checks off once selected". No logic/API/credential/executor/event-chain files were
touched; the live state polls the existing `/api/events` first-event signal only.

# Phase 14: Product sub-pages rebuild (editorial structure + real components)

The four `/product/*` pages are rebuilt as substantial tours of each pillar's
sub-features, with Attio-style rhythm (varied section shapes, quiet breathers,
1-2 Screen.studio mechanism moments per page). Static UI renders faithful real
console components; dynamic moments reserve Screen.studio slots. No fake traction,
no all-caps labels, sentence-case headlines with periods. Mobile: wide tables pan
horizontally inside showcase frames instead of clipping.

## Created

| File | Reason |
| --- | --- |
| `apps/web/components/marketing/product/showcase-evidence-panel.tsx` | Reversibility hero: faithful evidence record slice (ChainRow/HashCompare from chain-bits). |
| `apps/web/components/marketing/product/showcase-runs.tsx` | Monitor Runs section: faithful RUNS_GRID with IntegrityBadge and RunSummary mock rows. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/components/marketing/product/sections.tsx` | Breather, ScreenStudioSlot, FeatureBand; mobile hero padding; FeatureRow min-w-0 stacking. |
| `apps/web/components/marketing/product/primitives.tsx` | ShowcaseFrame hairline-only; ShowcaseScroll for mobile table pan. |
| `apps/web/app/product/monitor/page.tsx` | Tour: Activity (Screen.studio), Runs, Agents, Costs, honesty breather. |
| `apps/web/app/product/governance/page.tsx` | Tour: Rules, Rule firing (Screen.studio), Rule activity, Approvals, Trust tiers. |
| `apps/web/app/product/reversibility/page.tsx` | Evidence hero, Causal undo, undo Screen.studio, Connectors, breather. |
| `apps/web/app/product/integrity/page.tsx` | Hero, Hash chain Screen.studio + static row, Checkpoints, Verifier, breather. |
| `apps/web/components/marketing/product/showcase-*.tsx` | Real console components; mobile scroll; sentence-case labels. |
| `apps/web/app/console/chain-bits.tsx` | Tag labels to sentence case (shared with marketing). |
| `CHANGES.md` | This section. |

## Notes

Landing/home untouched. Screen.studio slots ship as framed placeholders until
recordings are dropped at `src`.

---

# Phase 15 — README and docs sync

**Branch:** `product-subpages-rebuild` (docs commit on same branch)

After the settings activation surface and product sub-page rebuilds, README,
internal architecture/onboarding docs, and public `/docs` pages are brought in
line with the current console IA and marketing site.

## Modified

| File | Reason |
| --- | --- |
| `README.md` | Settings workspace table; product tour URLs; Composio env vars in quick start. |
| `docs/internal/ARCHITECTURE.md` | MCP proxy marked shipped; phases 11–12 documented; remaining renumbered. |
| `docs/internal/ONBOARDING.md` | Runs in Observe; three capture doors; settings IA; product tours. |
| `apps/web/pages/docs/*.mdx` | Connect agents / Outbound connectors naming; docs home product links. |
| `apps/web/lib/gateway.ts`, `app/api/mcp/[slug]/route.ts`, `test-agents/src/live.ts` | User-facing strings aligned with new settings names. |
| `CHANGES.md` | This section. |

---

# Phase 16 — Connect activation listener, billion-dollar grade

**Branch:** `product-subpages-rebuild` → `main`

The Connect activation step's "Listening for your first request" indicator was a
flat pill that merely swapped its label text and pointed a prominent accent CTA
at an empty activity log. Rebuilt to the pattern the best developer products
actually ship (Stripe Workbench, Resend, Clerk onboarding): the **first real
event materializes inline** the instant it lands — living proof the wire is
connected — rather than a label flip.

## Behavior

- **Idle** is calm: one breathing accent "live" dot (the recording-light idiom,
  not a hard double-ping), muted "Listening…" copy, and a quiet, non-accent
  "Open activity" link (no premature CTA at an empty page).
- **Received** settles the row to green, reveals the actual event as a compact
  evidence line (status dot · `tool_name`/`action_type` · agent id · relative
  time), and only then promotes the link to an accent "View in activity →".
- Polls the EXISTING `/api/events` endpoint — no new surface, no logic change.

## Motion (Emil rules + the original prompt's tokens)

- New `.live-dot` heartbeat: a single soft ring expands on `--ease-out` 1800ms,
  steady dot beneath; dropped under `prefers-reduced-motion` and the in-app
  reduce-motion toggle.
- Reuses `.ui-settle` for the check and `.ui-reveal` (grid 0fr→1fr) for the event
  line, so the reveal animates to content height with no magic numbers and no
  layout shift. `aria-live="polite"` announces the state change.

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/console/settings/connect/connect-quickstart.tsx` | `WaitingIndicator` rebuilt: captures and reveals the matched event; `detect` → per-event `match`; relative-time + status-dot helpers. |
| `apps/web/app/console/settings/connect/connect-tabs.tsx` | Gateway call site uses the `match` predicate; MCP/SDK unchanged (default matcher). |
| `apps/web/app/globals.css` | `.live-dot` heartbeat keyframe + reduced-motion guard. |
| `CHANGES.md` | This section. |

# Phase 17 — Product pages: full-visibility revamp, no video

**Branch:** `product-subpages-rebuild` → `main`

The `/product/*` pages had two flaws that read as unfinished: the real console
surfaces were forced into narrow columns (and bled off-screen in the hero), so
wide tables **clipped at the right edge under `sm:overflow-hidden`**; and each
page reserved an empty "Demo recording" frame for a Screen.studio export that
was never dropped in. Revamped to the pattern the best product pages ship
(Linear / Vercel / Attio): the product *is* the demo, shown in full, animating on
its own — never on hover — with zero layout shift.

## What changed

- **Centered hero + one fully-visible preview.** `ProductHero` no longer bleeds
  the visual off the right edge. Copy is centered; the product sits below it,
  centered, at a width chosen for the surface: `preview="wide"` (≤1120px) for
  console tables, `preview="narrow"` (560px) for the focused record card. Every
  column is visible at every desktop width.
- **Wide tables in full-width bands, narrow surfaces in two-column rows.** Activity,
  Runs, Agents, Rules and Rule activity render in `FeatureBand` (full width) so
  nothing clips; Costs, Approvals, Tiers, Causal, Hashblock, Checkpoints, Verifier
  and the evidence card sit in alternating `FeatureRow`s that they fit cleanly.
- **No video.** `ScreenStudioSlot` / `ScreenStudioFrame` (and the hover-scale play
  button) are gone. The moments that needed motion are carried by the real
  showcases that already animate themselves on scroll-in: the feed streams, the
  chain verifies then breaks, the causal cone lights up, the reversals fire.
- **No jump.** All entrances are pure transform (opacity + translateY) over fixed
  frames; the streaming feed holds a constant row count and height; count-ups use
  `tabular-nums`. Start and end occupy the same box, so the page never reflows.

## Motion

- Hero copy + preview keep the CSS `.warg-hero-item` rise (reduced-motion fades).
- Showcase demos remain gated on `useInViewOnce` / `useLoopedPhases`, never hover,
  and resolve to their final state under `prefers-reduced-motion`.

## Modified

| File | Reason |
| --- | --- |
| `apps/web/components/marketing/product/sections.tsx` | `ProductHero` rebuilt to centered copy + a fully-visible, width-aware preview (`preview` prop); `ScreenStudioSlot` + `ScreenStudioFrame` removed. |
| `apps/web/app/product/monitor/page.tsx` | Recomposed: streaming hero, Runs band, Costs row, Agents band; video slot dropped. |
| `apps/web/app/product/governance/page.tsx` | Recomposed: rules hero (fires on its own), Rule activity band, Approvals + Tiers rows; duplicate rules row and video slot dropped. |
| `apps/web/app/product/reversibility/page.tsx` | Recomposed: narrow evidence-record hero, Causal + Connectors rows; video slot dropped. |
| `apps/web/app/product/integrity/page.tsx` | Recomposed: narrow chain-verify hero (breaks on its own), Hash chain / Checkpoints / Verifier alternating rows; video slot dropped. |
| `apps/web/components/marketing/product/showcase-activity.tsx` | Table min-width 1040→960 so it shows in full at every desktop width. |
| `apps/web/components/marketing/product/showcase-runs.tsx` | Table min-width 980→940 for full visibility in a band. |
| `apps/web/components/marketing/product/showcase-reversals.tsx` | List min-width 560→520 so it fits a two-column row without clipping. |
| `CHANGES.md` | This section. |

# Phase 18 — Product pages: fidelity re-audit + zero-flicker streams

**Branch:** `main`

Follow-up on the revamp. Two issues remained: (1) the streaming showcases
**flickered the page up and down** — prepending a row and slicing the tail makes a
transform-only entrance teleport every existing row down one slot, because a
transform reserves no layout; and (2) the Runs showcase **improvised** a table
instead of rendering the real console component, and the cost stat strip was
cramped in a narrow row. Re-audited every showcase against its console source so
nothing is invented.

## What changed

- **Zero-flicker streaming (`StreamRows`).** New shared primitive: each row
  animates its OWN height (0 → auto on enter, → 0 on exit) inside an
  `AnimatePresence` with `initial={false}`. The incoming row unfolds at the top
  while the outgoing row folds away at the bottom, so the rows between slide
  smoothly and the feed's total height stays constant — the frame never resizes.
  Adopted by Activity, Reversals, and Rule activity.
- **Runs renders the real `RunsList`.** The invented 10-column table is gone; the
  showcase now mounts `app/console/runs.tsx`'s `RunsList` (same grid, columns,
  `RunRollup`, integrity resolver) fed mock `Run` objects. Integrity resolves
  verifying → verified top-to-bottom on a loop, with no layout shift. If the
  console list changes, the marketing surface changes with it.
- **Costs in a full-width band.** The 4-up `Stat` strip + `CostTable` moved from a
  narrow `FeatureRow` (where the value tiles were cramped) into a `FeatureBand`,
  so the metric strip matches the real console's breathing room.
- **Evidence panel: no height jump.** The verdict line (verified vs tampered copy
  of different lengths) now stacks both strings in the same grid cell and
  cross-fades, so the block is always as tall as the longer copy at any width.
- **Connectors as perfect tiles + more logos.** Action rows are bottom-pinned
  (`mt-auto`) so every Connect button sits on the same baseline regardless of
  description/chip height; the primary button fills the tile when there's no
  secondary action; the redundant top-right "Soon" pill is folded into a single
  bottom affordance. Catalog filled out with real brand marks (Discord, Mailchimp,
  Zapier, Asana, Trello, ClickUp, Calendly, QuickBooks, Sentry, PagerDuty).

## Modified

| File | Reason |
| --- | --- |
| `apps/web/components/marketing/product/primitives.tsx` | New `StreamRows` height-conveyor primitive (jump-free live feed). |
| `apps/web/components/marketing/product/showcase-activity.tsx` | Stream via `StreamRows`; drop per-row transform entrance. |
| `apps/web/components/marketing/product/showcase-reversals.tsx` | Stream via `StreamRows`. |
| `apps/web/components/marketing/product/showcase-rule-activity.tsx` | Stream via `StreamRows`. |
| `apps/web/components/marketing/product/showcase-runs.tsx` | Render the real `RunsList` with mock `Run`s; looped top-down integrity. |
| `apps/web/components/marketing/product/showcase-evidence-panel.tsx` | Stack both verdict strings in one grid cell + cross-fade (no height jump). |
| `apps/web/app/product/monitor/page.tsx` | Costs moved from row → full-width band; drop unused `FeatureRow` import. |
| `apps/web/app/console/settings/connectors/page.tsx` | Bottom-pin action rows into even tiles; full-width primary when no secondary. |
| `apps/web/app/console/settings/brand-marks.tsx` | Real brand marks for the added connectors. |
| `apps/web/lib/connectors/catalog.ts` | Expanded `SOON_CARDS` across categories with the new brands. |
| `CHANGES.md` | This section. |

# Phase 19 - Size-locked motion, no em-dashes, cost fidelity

**Branch:** `main`

The streaming showcases still resized the page. Root cause: the feed animated row
`height` (0 to auto), and height is a layout property, so the whole page below
reflowed every tick. Per Emil Kowalski's rules (animate transform and opacity
only, never height/width/layout) the fix is a transform-only conveyor in a
fixed-size clip. Also: removed every em-dash from the landing and product copy
(house rule), and made the Costs showcase render the real console composition
instead of a single improvised table.

## What changed

- **StreamConveyor (transform-only, fixed size).** New primitive replacing the
  height-animating `StreamRows`. A clip is locked to an exact pixel height
  (visible rows times the measured row height); a track of rows slides via
  `translateY` (GPU transform) and the overflow row is trimmed invisibly after
  the slide. The outer box is identical at the start and end of every tick, so
  the page below can never reflow. Adopted by Activity, Reversals, Rule activity,
  and Checkpoints (which previously teleported its rows on insert).
- **Every looping showcase audited for size changes.** Chain-verify, agents,
  tiers, approvals, evidence-verify, causal and rev-classes confirmed to swap
  only color/icon/opacity or transform, never element count or box height. The
  evidence-panel and hash-block verdict captions now stack both strings in one
  grid cell and cross-fade, so they are always the height of the longer copy.
- **No em-dashes.** Replaced all 100+ em-dashes across the landing components,
  the product pages, and page titles. Visible copy got proper punctuation
  (periods/commas); titles use a middot separator.
- **Costs match the console.** The showcase now renders the metric strip plus the
  By agent, By model, and Top runs tables in the same composition as
  `app/console/monitor/costs`, in a full-width band, instead of one lone table.

## Motion (Emil)

- Conveyor easing is `cubic-bezier(0.32, 0.72, 0, 1)` (the iOS drawer curve) at
  ~460ms; entrances elsewhere stay transform + opacity on the house ease-out.
- All loops remain gated on `useInViewOnce` / `useLoopedPhases`, never hover, and
  resolve to their final state under `prefers-reduced-motion`.

## Modified

| File | Reason |
| --- | --- |
| `apps/web/components/marketing/product/primitives.tsx` | `StreamConveyor` (transform-only fixed-size feed) replaces `StreamRows`. |
| `apps/web/components/marketing/product/showcase-activity.tsx` | Stream via `StreamConveyor`; integrity from settle state. |
| `apps/web/components/marketing/product/showcase-reversals.tsx` | Stream via `StreamConveyor`. |
| `apps/web/components/marketing/product/showcase-rule-activity.tsx` | Stream via `StreamConveyor`. |
| `apps/web/components/marketing/product/showcase-checkpoints.tsx` | Insert via `StreamConveyor` (no row teleport). |
| `apps/web/components/marketing/product/showcase-hashblock.tsx` | Verdict caption stacked + cross-fade (no height jump). |
| `apps/web/components/marketing/product/showcase-costs.tsx` | Full console composition: strip + By agent + By model + Top runs. |
| `apps/web/app/product/*/page.tsx`, `*/layout.tsx`, `app/page.tsx`, `app/layout.tsx` | Em-dashes removed from copy and titles. |

# Phase 20 - Gmail + Google Sheets connectors (Composio-executed)

**Branch:** `main`

OAuth was added for Slack, Gmail, and Google Sheets, but connecting them did
nothing: only GitHub and Shopify had descriptors that consumed Composio, Slack is
approval-routing via its own app, and Gmail/Sheets were catalog placeholders. This
phase closes the gap between "OAuth connected" and "the connection does real work"
for Gmail and Google Sheets, and makes connection liveness verifiable.

The key move: these connectors execute through **Composio's tool API**
(`POST /api/v3/tools/execute/{slug}`) rather than a stored token. Google access
tokens expire hourly; copying one into warg's store would go stale. Instead the
connectors declare **no credentialKeys** (the connected account is the credential)
and `perform()` runs the inverse via Composio, scoped to `warg:<accountId>`, which
Composio keeps live and refreshed. This is an additive `composio` field on
`ConnectorRuntime`; every existing connector and test is untouched.

## What changed

- **Google Sheets connector (genuinely reversible).** `clear_sheet_values` clears
  the exact range an append wrote (`GOOGLESHEETS_CLEAR_VALUES`);
  `restore_sheet_values` rewrites the captured prior cell values
  (`GOOGLESHEETS_VALUES_UPDATE`). Like Postgres, it declines (recorded mode)
  without the coordinates / prior state rather than guess. Distinct inverse names
  so it never shadows Postgres' generic create/update/delete_record.
- **Gmail connector (honest compensation).** A sent email cannot be unsent, so the
  default stays `irreversible`; `send_correction_email` sends a follow-up
  correction to the same recipient (`GMAIL_SEND_EMAIL`). Opt in per account with a
  rule `send_email -> compensable, inverse send_correction_email`.
- **Reversibility defaults** gain `append_sheet_row -> clear_sheet_values` and
  `update_sheet_values -> restore_sheet_values` (both reversible), so the cone
  preview and coverage panel light up once connected.
- **Verification.** `GET /api/connectors/<id>/status` asks Composio whether the
  account's connection is `ACTIVE` and returns only the status (never a token) -
  the honest answer to "will it work after I connect?".
- **Catalog.** Gmail and Google Sheets are now native OAuth cards (one-click
  Connect, no API-key paste path, Reconnect/Disconnect menu); Google Sheets left
  the coming-soon list. Added a Gmail brand mark.

## Created

| File | Reason |
| --- | --- |
| `apps/web/lib/connectors/composio-execute.ts` | Execute one Composio tool for an account, server-to-server, scoped to its user id; never throws (maps failures to recorded/failed). |
| `apps/web/lib/connectors/googlesheets.ts` | Google Sheets connector: clear/restore inverses via Composio; refuses without coordinates / prior values. |
| `apps/web/lib/connectors/gmail.ts` | Gmail connector: send a correction to the original recipient when a send is undone. |
| `apps/web/app/api/connectors/[id]/status/route.ts` | Connection liveness check (Composio ACTIVE), non-secret status only. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/lib/connectors/types.ts` | Additive optional `composio?: { userId }` on `ConnectorRuntime` for tool-API execution. |
| `apps/web/lib/connectors/registry.ts` | Register the Gmail and Google Sheets connectors. |
| `apps/web/lib/connectors/catalog.ts` | `nativeOAuth()` cards for Gmail + Sheets; remove Sheets from coming-soon. |
| `apps/web/lib/executors/registry.ts` | Thread `composio: { userId }` into the connector runtime when Composio is configured. |
| `apps/web/lib/reversibility.ts` | Default rules for sheet append/update inverses; note the Gmail opt-in on send_email. |
| `apps/web/app/api/connectors/[id]/callback/route.ts` | Honest OAuth hint for token-less Composio connectors. |
| `apps/web/app/console/settings/brand-marks.tsx` | Gmail brand mark. |
| `apps/web/test/connectors.test.ts` | Tests: registry ownership, sheet/gmail inverse building + declines, Composio-execute perform() success/failure/unconfigured. |
| `apps/web/pages/docs/connectors.mdx`, `.env.example` | Document the Composio-executed connectors, verification, and the two new auth config ids. |

# Phase 21 - Slack one-click connect + connect-flow honesty

**Branch:** `main`

Clicking "Connect" on Slack and Gmail did nothing. Two distinct causes, both
fixed:

1. **Env, not code.** Gmail/Sheets/Slack were correct, but the runtime was missing
   their Composio auth config ids. Production had only the GitHub/Shopify ids, so
   `isConnectableViaComposio()` returned false and the connect route fell back. The
   three missing ids (`COMPOSIO_GMAIL_AUTH_CONFIG_ID`,
   `COMPOSIO_GOOGLESHEETS_AUTH_CONFIG_ID`, `COMPOSIO_SLACK_AUTH_CONFIG_ID`) were
   added to Vercel Production. Local dev now loads the root `.env` via a gitignored
   `apps/web/.env.local` symlink.
2. **Slack had no connector.** It was a hand-built approvals-only card; the
   Composio Slack auth config the account created was never wired to anything, so
   the connect route returned `unknown_connector`. This phase adds the Slack
   connector and makes the card one-click OAuth, while keeping approvals intact.

## What changed

- **Slack connector (Composio-executed, genuinely reversible).** A posted message
  carries a `ts` that, with its channel, identifies it exactly, so
  `delete_slack_message` deletes it (`SLACK_DELETES_A_MESSAGE_FROM_A_CHAT`). It also
  owns `post_slack_message`, a forward notice on undo (`SLACK_CHAT_POST_MESSAGE`).
  Like Sheets it declines without the channel + ts rather than guess. No
  credentialKeys; executes via Composio scoped to `warg:<accountId>`.
- **One card, two arms.** The Slack card is now primary one-click **Connect**
  (Composio OAuth) with a secondary **Approvals setup** drawer (the signing secret
  + channel its Approve/Deny cards need, which Composio does not grant). Both share
  the same `slack` connection row.
- **No clobbering.** The OAuth callback no longer overwrites a richer existing
  provider row (e.g. Slack's approvals blob) with the empty Composio marker; the
  OAuth connection still works (execution uses the Composio entity).
- **No silent dead-ends.** When one-click OAuth is unconfigured/unavailable, an
  OAuth-only connector now redirects with `?error=oauth_unconfigured` (a visible
  message) instead of a no-op paste path.
- **Reversibility defaults** gain `post_slack_message -> delete_slack_message` and
  `send_slack_message -> delete_slack_message` (both reversible).

## Created

| File | Reason |
| --- | --- |
| `apps/web/lib/connectors/slack.ts` | Slack connector: delete a posted message (channel + ts) or post a notice on undo, via Composio; refuses to delete without the ts. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/lib/connectors/registry.ts` | Register the Slack connector. |
| `apps/web/lib/connectors/catalog.ts` | Slack card is now native OAuth (Connect) + `secondaryLabel` "Approvals setup"; added `secondaryLabel` to CatalogCard. |
| `apps/web/lib/reversibility.ts` | Default rules for Slack post -> delete inverses. |
| `apps/web/app/api/connectors/[id]/connect/route.ts` | OAuth-only connectors surface `oauth_unconfigured` instead of a dead paste redirect. |
| `apps/web/app/api/connectors/[id]/callback/route.ts` | Do not overwrite a richer existing row with the empty Composio marker. |
| `apps/web/app/console/settings/connectors/page.tsx` | Honor `card.secondaryLabel`; connected OAuth cards keep a drawer item (Approvals setup); accurate `oauth_unconfigured` copy. |
| `apps/web/test/connectors.test.ts` | Tests: Slack registry ownership, delete/post inverse building + declines, Composio-execute perform(). |
| `apps/web/pages/docs/connectors.mdx`, `.env.example` | Document the Slack connector and `COMPOSIO_SLACK_AUTH_CONFIG_ID`. |

# Phase 22 - Integrations page (Developers nav)

**Branch:** `main`

A marketing-layer `/integrations` page, structured section-by-section like
lovable.dev/connect but rendered entirely in warg's restraint: warm off-white
background (#FCFBF9), Inter + JetBrains Mono, one indigo accent (#5B5BD6, no
rainbow), sentence-case headlines with periods, no em-dashes. It replaces the
"API reference" entry in the Developers nav dropdown.

## What it is

- **Hero with the wire-convergence visual.** Real connector app-icons float left
  and right, joined by thin curved indigo->grey wires that converge inward onto
  the warg mark at the center: the thesis in one image, every action flows
  through warg. Built as SVG/CSS now (0..100 viewBox + `non-scaling-stroke` so
  paths line up with percentage-positioned HTML tiles), with a CSS draw-in on
  load (`pathLength=1` + stroke-dashoffset, off the main thread). Reduced motion
  lands on the resolved drawn state. Structured to swap to a `.riv` later.
- **Featured connectors.** Three restrained near-black->indigo gradient cards
  (Stripe, GitHub, Shopify), each floating a small console-style surface that
  mirrors what warg actually does, with a warg-voice one-liner. Soft elevation,
  hover lift.
- **Explore all connectors.** A responsive 1/2/3 grid built from the connector
  catalog. Capability chips ("Executes undo", "Routes approvals", "Captures via
  MCP", "Coming soon") are read from the descriptors, never hand-typed, so they
  cannot lie. Every card links to `/docs/connectors`.
- **Universal + enterprise.** Two side-by-side cards: the universal MCP connector
  (-> `/docs/mcp`) and a "Need something specific?" contact card (-> `/contact`).
- **FAQ + closing CTA.** A centered accordion (grid-rows 0fr->1fr, the console's
  `.ui-reveal`) in honest warg voice, then the shared closing CTA + footer.

## Created

| File | Reason |
| --- | --- |
| `apps/web/app/integrations/page.tsx` | The page: warm-bg hero + sections + closing CTA. |
| `apps/web/app/integrations/layout.tsx` | Route metadata (title/description). |
| `apps/web/components/marketing/integrations/wire-convergence.tsx` | The hero's signature SVG/CSS wire visual with animated draw-in; real logos via the catalog BrandMark; structured for a future Rive swap. |
| `apps/web/components/marketing/integrations/cards.tsx` | Featured cards, the descriptor-derived explore grid, and the universal + enterprise pair. |
| `apps/web/components/marketing/integrations/faq.tsx` | Centered collapsible FAQ in warg voice. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/lib/site.ts` | Developers nav: replace "API reference" with "Integrations" (`/integrations`, PlugsConnected icon). |
| `apps/web/app/globals.css` | Add `.warg-wire` (stroke draw-in) and `.warg-pop` (tile/node entrance) with reduced-motion fallbacks. |

## Untouched by design

No console/app UI changes. Connector descriptors, catalog data, and the
BrandMark logo component are reused as-is (read-only) so labels and logos stay
honest. The shared SiteHeader and Section7_Footer are reused; only the nav data
changed.

# Phase 23 - Integrations page full revamp (hero, bg, sizing, per-connector pages)

**Branch:** `main`

A ground-up rebuild of `/integrations`: a real animated convergence hero, the
correct warm background pulled from the design system, a properly aligned and
scaled layout, crisp vector logos under one uniform treatment, and a dedicated
page for every connector.

## What changed

- **Design-system background.** Added a `--marketing` token (#FCFBF9, warm
  off-white) to globals.css and a `bg-marketing` Tailwind color. The whole page
  (and every per-connector page) sits on one consistent warm base; sections
  differentiate by spacing, not by jarring bg shifts. (The old build hard-coded
  an inline hex; now it is a token.)
- **Convergence hero (Canvas, animated).** Real connector logos sit left and
  right as big rounded tiles; smooth curved bezier wires converge onto the warg
  mark, with light pulses flowing continuously INWARD and the center breathing.
  Drawn on a DPR-aware `<canvas>` via requestAnimationFrame (off the layout/paint
  path), with two Rive-style inputs: `inView` (IntersectionObserver gates the
  loop) and `hover` (intensifies + speeds the pulses). prefers-reduced-motion
  renders one clean static frame. Structured behind a clean component seam so a
  real `.riv` (authored in the Rive editor, wired with the rive-interactive
  skill's useRive/useStateMachineInput) can replace it with no page change.
  Note: the skill integrates a `.riv`; it does not author the binary, which needs
  the Rive editor, so the shipped, deploy-safe hero is Canvas.
- **Uniform HQ logos.** One `ConnectorLogo` tile (white rounded square, hairline
  ring, brand's real vector mark centered, glyph scales with size) used in the
  hero, featured cards, grid, and per-connector pages. Vector marks stay sharp at
  any size; no blurry raster, no mismatched sizing.
- **Container, sizing, rhythm.** Every section aligns to one `CONTAINER`
  (max-w-6xl + consistent padding) with one tight vertical rhythm
  (py-14/16), featured pulled up under the hero. No mis-scaled blocks, no canyons.
- **Per-connector pages `/integrations/[slug]`.** Generated from the
  descriptor-driven entries (`lib/integrations.ts`). Live connectors get the full
  page (what warg does, the real executable inverses from the descriptor, connect
  steps + an honest descriptor code block, docs links); coming-soon connectors
  get a lighter page clearly marked, with no fake connect and a pointer to the
  universal MCP path. Every featured + grid card links to its own slug page.

## Created

| File | Reason |
| --- | --- |
| `apps/web/lib/integrations.ts` | Descriptor-driven entries (slug, labels, executable inverses) + the shared CONTAINER; single source for the surface and the [slug] pages. |
| `apps/web/components/marketing/integrations/logo.tsx` | Uniform crisp-vector ConnectorLogo tile. |
| `apps/web/components/marketing/integrations/hero-convergence.tsx` | Canvas convergence hero (curved wires, inward pulses, breathing center, inView/hover, reduced-motion static). |
| `apps/web/app/integrations/[slug]/page.tsx` | Per-connector page template (live full / coming-soon light), static-generated from descriptors. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/globals.css` | Add `--marketing` token; remove the obsolete CSS wire animation (replaced by the Canvas hero). |
| `apps/web/tailwind.config.ts` | Add the `marketing` color. |
| `apps/web/app/integrations/page.tsx` | Rebuild on the warm token, the Canvas hero, the shared container, and tight rhythm; CTA scrolls to the grid. |
| `apps/web/components/marketing/integrations/cards.tsx` | Featured + grid + universal read from descriptor entries, use ConnectorLogo, route to /integrations/[slug], align to CONTAINER with tighter rhythm. |
| `apps/web/components/marketing/integrations/faq.tsx` | Match the new vertical rhythm. |

## Removed

| File | Reason |
| --- | --- |
| `apps/web/components/marketing/integrations/wire-convergence.tsx` | Replaced by the Canvas hero-convergence. |

## Untouched by design

No console/app UI changes. Connector descriptors, catalog data, and the BRAND
logo registry are reused read-only so labels and logos stay honest. The shared
SiteHeader and Section7_Footer are reused.

# Phase 24: Integrations page corrections

Direct fixes to the three reported issues: wrong background, cards animating in,
and connector clicks landing in docs instead of the site.

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/globals.css` | Remove the `--marketing` token: the page now uses the same base surface as the rest of the site. |
| `apps/web/tailwind.config.ts` | Remove the now-unused `marketing` color. |
| `apps/web/app/integrations/page.tsx` | Use `bg-background` (matches the rest of the site), not the warm off-white. |
| `apps/web/app/integrations/[slug]/page.tsx` | Use `bg-background` so per-connector pages match the site. |
| `apps/web/components/marketing/integrations/cards.tsx` | Render the featured + grid cards all present (no scroll-in "appear" animation); every card still routes to its own `/integrations/[slug]` page on the site, not docs. |

# Phase: Fumadocs docs site (themed to warg, mounted at /docs)

Replaced the Nextra (Pages Router) docs with a real Fumadocs site (Core + UI +
MDX) mounted at /docs as an isolated App-Router route group, themed to warg, with
a Composio-style landing home, ⌘K search, left nav tree, right on-page rail,
prev/next, and a light/dark toggle. Per-connector docs pages (`/docs/integrations/[slug]`)
are descriptor-derived, and the marketing integrations cards now open them.
Pinned to the Fumadocs v14 line because it is the last major that supports Next 14
/ React 18 (same constraint that put us on Nextra 3); no framework upgrade.

## Created

| File | Reason |
| --- | --- |
| `apps/web/source.config.ts` | Fumadocs MDX source definition (content/docs/**). |
| `apps/web/lib/source.ts` | The loader: page tree, page lookup, search index, prev/next from one source. |
| `apps/web/mdx-components.tsx` | MDX component map: Fumadocs defaults + Callout/Steps/Tabs + the warg landing components and ConnectorIndex. |
| `apps/web/app/layout.config.tsx` | Shared docs chrome options (warg wordmark back to home, product/integrations/console links); reusable for a future docs.trywarg.com. |
| `apps/web/app/docs/layout.tsx` | The /docs route-group layout: DocsLayout + RootProvider (theme.enabled false so it drives the app's existing next-themes provider, no nesting). |
| `apps/web/app/docs/[[...slug]]/page.tsx` | Renders any MDX doc with DocsPage/DocsBody/DocsTitle; static params + metadata. Next 14 sync params. |
| `apps/web/app/docs/docs-theme.css` | Docs-scoped prose polish (Inter tracking, JBM inline code, hairline links) under #nd-docs so nothing leaks to the app. |
| `apps/web/app/docs/integrations/[slug]/page.tsx` | Per-connector docs page, descriptor-derived (what warg does, the executable inverses, how to connect), inside the docs chrome. Replaces the old marketing /integrations/[slug]. |
| `apps/web/app/api/search/route.ts` | ⌘K search endpoint via createFromSource(source). |
| `apps/web/components/docs/landing.tsx` | Custom animated MDX components for the home: CapabilityGrid (cycling pillars), EventFeed (staggered live rows), QuickstartPanel (tabbed base_url swap), DocCards/DocCard. transform/opacity only, prefers-reduced-motion respected. |
| `apps/web/components/docs/connector-index.tsx` | The integrations hub grid; every connector links to its own /docs/integrations/[slug]. |
| `apps/web/content/docs/*.mdx` | All 16 docs migrated from Nextra to Fumadocs MDX (Tabs.Tab to Tab, type="warning" to "warn", heading-steps to Step, em-dashes removed, brand lowercased), plus the landing-style index.mdx and the integrations.mdx hub. |
| `apps/web/content/docs/meta.json` | The left-nav order with sentence-case section separators. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/next.config.mjs` | Swap withNextra for createMDX (Fumadocs). |
| `apps/web/tailwind.config.ts` | Add the Fumadocs preset (addGlobalColors false, modifyContainer false) and content paths; fd-* tokens stay namespaced so they never collide with the warg system. |
| `apps/web/app/globals.css` | Map the Fumadocs --fd-* tokens onto warg's palette (warm off-white light, deep neutral dark, single #5B5BD6 accent, hairline borders), light and dark. The pre-existing unlayered body/* rules keep the preset's global base from bleeding into marketing/console. |
| `apps/web/components/marketing/integrations/cards.tsx` | Cards now open /docs/integrations/[slug] (the connector's docs page), not the site. |
| `apps/web/package.json` | Add fumadocs-core/ui/mdx + @types/mdx; remove nextra and nextra-theme-docs; add postinstall (fumadocs-mdx) to generate .source. |
| `package.json` | pnpm.onlyBuiltDependencies: ["esbuild"] (fumadocs-mdx compiles its config with esbuild). |
| `.gitignore` | Ignore the generated apps/web/.source. |

## Removed

| File | Reason |
| --- | --- |
| `apps/web/pages/**` | The entire Nextra Pages-Router docs (16 MDX + _meta.ts + _app.tsx); migrated to content/docs. |
| `apps/web/theme.config.tsx` | Nextra theme config, no longer used. |
| `apps/web/styles/docs-overrides.css` | Nextra CSS overrides, no longer used. |
| `apps/web/app/integrations/[slug]/page.tsx` | Per-connector pages now live in the docs; the marketing version is superseded. |

# Phase: Docs craft pass (Composio-grade landing-docs, warg-original)

Brought the /docs surface up to Composio's craft level while staying warg-original:
a full top header, an alive hero with a live Monitor panel, and the four bento
cards each running their own on-scroll mini-demo. Studied Composio's docs and
fumadocs.dev for the patterns (full header, animated hero, live bento, eyebrows,
prominent search, theme toggle top-right); built warg's own components, content,
voice, and palette. No Composio code, prose, or designs were copied.

## Created

| File | Reason |
| --- | --- |
| `apps/web/components/docs/docs-navbar.tsx` | The full top header: warg // docs wordmark, inline nav (Docs/Quickstart/Connectors/Reference) with active state, a prominent search box showing ⌘K, a Main site link, GitHub, and the theme toggle top-right. Replaces Fumadocs' default chrome (wordmark + bare "..." menu + sidebar search) via DocsLayout's nav.component. Search and theme are Fumadocs' real widgets, so the ⌘K dialog and next-themes toggle keep working. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/app/docs/layout.tsx` | Mount the custom DocsNavbar as nav.component; hide the sidebar's duplicate search (sidebar.hideSearch) and disable its theme switch (disableThemeSwitch) since both now live in the header; passing no links removes the bare "..." sidebar menu. |
| `apps/web/components/docs/landing.tsx` | Add DocsHero (eyebrow + headline + intro + CTAs beside a live MonitorFeed whose rows stagger in and settle from Pending to a verdict, fixed row count so it never resizes) and Eyebrow. Replace the static CapabilityGrid with CapabilityBento: four cards each with an on-scroll mini-demo (Record appends a hash, Intercept halts an action at the boundary, Govern pulses an approval, Reverse flips a row to reversed), one motion per card, staggered, transform/opacity only inside fixed-height stages, reduced-motion shows the resolved state. EventFeed and CapabilityGrid kept as aliases for MDX compat. |
| `apps/web/content/docs/index.mdx` | Lead with DocsHero, add uppercase eyebrows above each section, and use the new bento. |
| `apps/web/app/docs/[[...slug]]/page.tsx` | The home is a landing page: skip the default DocsTitle/DocsDescription so the hero owns the headline; every other page keeps the standard docs header. |
| `apps/web/app/docs/docs-theme.css` | Correct the prose scope to #nd-docs-layout (the real docs <main> id; the old #nd-docs never matched) and publish --fd-nav-height: 3.5rem there so the sidebar and on-page rail sit beneath the sticky header. |
| `apps/web/mdx-components.tsx` | Register DocsHero, CapabilityBento, and Eyebrow. |

## Removed

| File | Reason |
| --- | --- |
| `apps/web/app/layout.config.tsx` | Superseded by DocsNavbar, which now owns the docs chrome and is equally portable to a future docs.trywarg.com. |

## Notes

- The Fumadocs search/theme/sidebar-trigger widgets resolve their icons from
  client-only state, so SSR'ing them caused a hydration mismatch that cascaded
  the whole root into client rendering. They now render same-size placeholders
  until mounted, then swap in, no mismatch and no layout shift.
- Fumadocs' compiled style.css loads after our globals and redefines
  .hidden/.flex unconditionally, which beat our media-query show variants. The
  header's responsive display toggles use Tailwind's ! modifier (md:!flex,
  lg:!flex, sm:!inline-flex, lg:!hidden, md:!hidden) so they win.
