# warg — LAYOUT.md (composition grammar + frame)

The layer above primitives. PRIMITIVES.md is the vocabulary (StatusGlyph, Menu, Pill, Button,
Toggle, Select, Segmented, Row); this is the **grammar** — how they compose into screens: the
frame, the spatial detail, when to use what, where info sits, and why. Stays strictly in the
Linear / NicelyDone lane we studied (cites LINEAR-FORENSICS §X throughout). Nothing here is a new
design direction; it is Linear's composition model translated to warg's entities.

> Rule (same as DESIGN.md / PRIMITIVES.md): the spec describes the code. When the frame ships,
> this doc is updated to match. No produce-then-iterate — every screen is blueprinted here first.

`[CONFIRM]` marks a value or data assumption to verify before it's locked.

---

## 1. Frame & spatial detail (pin every number once; then it's law)

The reason "little details" feel infinite is they're decided ad-hoc. Pinned here, they stop being
questions. **Audit found 7 raw radius values in the repo (4 / 6 / 6 / 7 / 8 / 12 / 9999px) — no
scale.** That fragmentation IS the boxy/inconsistent feeling. Collapse to the scale below.

### 1.1 Radius scale (Vercel nesting rule: child ≤ parent, concentric)
| Token | Value | Use |
|---|---|---|
| `radius-frame` | 12px | the floating content canvas + the rail panel (the largest rounded containers); top of the scale |
| `radius-surface` | 10px | genuine containers: side panel, floating menu, modal, code/diff chip |
| `radius-control` | 6px | buttons, inputs, segmented, pills-on-controls, the row wash |
| `radius-full` | 9999px | circles only: status dots, avatars, the workspace mark |

**Nesting law:** a child's radius is always ≤ its parent's, concentric. A chip (6) inside a panel
(10) inside the frame (12) nests cleanly. Never a larger radius inside a smaller one — that's the
corner-fighting that reads as amateur. Kill the orphan 4px and 7px values; map everything to the
four tokens. **LOCKED — 12/10/6/full is the scale and the nesting law (child ≤ parent) holds.**

### 1.2 The shell (three-zone, floating panels on grey — per LINEAR-FORENSICS §5)
```
┌ nav ─────╷ ┌ content ───────────────────────┐ ┌ rail ─┐
│ 228px    │ │ fluid (max-measure ~1080 dash  │ │ 280px │
│ /64px    │ │  ~720 settings)                │ │ (poly,│
│ full-ht  │ │ WHITE canvas, rounded-frame,   │ │ fixed)│
│ chrome,  │ │ floats on the grey ground      │ │ float │
│ search   │ └────────────────────────────────┘ └───────┘
│ in header│        ↑ p-2 gutter + gap-2 seam; pb-10 slim status strip
└──────────╵ [? help] · · · · · · · · · · · · · · · · [✦ Ask warg]
Floating: the full-height nav + the grey ground are ONE chrome (bg-shell-ground); the
content canvas + the rail are WHITE rounded-frame panels that FLOAT on that ground —
inset by the p-2 gutter, hairline border + faint resting shadow. The canvas + rail stop
short of the bottom (pb-10) so a SLIM status strip clears below them — a quiet "?" help
docked bottom-LEFT and Ask warg bottom-RIGHT (Linear's status bar).
NO global top bar — identity + search live in the nav header (Linear §5).
```
**RESOLVED — floating panels on the grey ground; the canvas + rail are rounded WHITE panels**
(this supersedes the brief "flat hairline-divided" experiment, which read too plain — the floating
panels are the look we keep). The nav + ground share `bg-shell-ground` (`#EBEDF0`); the canvas + rail
float as `bg-background` panels with `rounded-frame` + a faint resting shadow. The radius scale (§1.1)
applies; shadows beyond the faint resting one are reserved for true overlays.
- **Nav:** full-height 228px expanded / 64px collapsed, flush to the viewport's left edge.
  Grey chrome (`bg-shell-ground`, `#EBEDF0`), shared with the ground. It carries **no right border** when
  docked (the p-2 gutter + the content panel's own rounded border are the nav↔content separation); a
  hairline + soft shadow appear only when it floats as an overlay in hover/collapsed mode (§6 exception).
  The nav **header** holds identity + search: `WorkspaceSwitcher` + a magnifier (⌘K). No global top bar,
  no persistent theme control (theme is ⌘K + Settings → Appearance).
- **Content:** the canvas (`bg-background`, `#FCFCFD`) is a WHITE panel that **floats** on the grey
  ground — `rounded-frame`, hairline border, faint resting shadow, inset by the p-2 gutter. It stops
  short of the bottom (the wrapper's pb-10) so the slim status strip clears below it. The toolbar/list
  scroll inside it.
- **Status strip (Linear's status bar):** the slim `pb-10` band below the panels. Bottom-LEFT: a quiet
  ghost **"?" help** (`ShellHelp` in `layout.tsx`) — an anchored `MenuPopover` with Documentation + the ⌘K
  command palette, nearly invisible at rest. Bottom-RIGHT: **Ask warg**. Both sit at `bottom-2`.
- **The warg agent (Linear's agent model — actor + conversational surface + settings home):** warg's
  agent is a first-class workspace **ACTOR**, not a corner chatbot. It has three seams, and the shell is
  built to RECEIVE it correctly (the agent itself ships in its own deliberate pass — do NOT improvise it):
  1. **Conversational surface — "Ask warg"** (`components/ask-warg.tsx`): a QUIET GHOST affordance docked
     to the **shell's bottom-right corner** — the slim status strip the shortened canvas + rail (pb-10)
     leave below them (Linear's "Ask Linear") — an icon + "Ask warg" label with a
     small history icon beside it, **no fill, no border, no resting shadow** (nearly invisible until
     wanted; not a filled pill). It pops out a floating **card** over the canvas (origin bottom-right,
     scale+fade, 200ms ease-out): `radius-surface`, soft overlay shadow, **expand / minimize / close**
     controls top-right, a Beta tag by the title — a floating window, NOT a layout-pushing drawer or
     full-height rail. This is ONE surface of the agent — the agent's chat, not "search" and not a generic
     chatbot. Presentational until the assistant is wired; the welcome state links to the config home.
  2. **Config home — Settings → AI & Agents** (`/console/settings/agents`): the agent's real home (plan-
     gated, with skills + automations, mirroring Linear's "AI & Agents"), so it's never an orphan widget.
     Reserved/stub now; grows here.
  3. **Actor on records (the seam — NOT built yet):** the agent should appear wherever actors appear — on
     an approval, a run — using the SAME non-human actor treatment warg already models for the
     `__governance__` / System actor (`GOV_AGENT`, `lib/trust.ts`). Future passes build the agent as a
     **participant** (@-mentionable, assignable, shown with its StatusGlyph/identity on the records it
     touches), NOT a bolt-on chat popup. Don't design any surface assuming the only AI affordance is the
     chat card.
- **No collapse button:** there is no footer "collapse sidebar" control (Linear has none). The nav is
  expanded by default; the icon-only / hover modes remain reachable from Settings → Appearance.
- **Content width — the Linear law (RESOLVED):** fixed content, elastic whitespace. The nav and the
  280px rail never flex; a list's width is **content-driven** — it caps where that page's row content
  naturally ends and is docked left, so the ONLY variable element is the whitespace between the list
  and the rail (growing on a wide monitor, shrinking on a narrow one). The cap is **per-page, not a
  global number**: a page with more columns caps wider (Approvals ~1000px: glyph · amount · order ·
  reason · time; Runs ~1200px: glyph · goal · break · steps · duration · cost · held · undos · status
  · age). Both obey one law — they just carry different amounts of data. Whitespace is always *outside*
  the content+rail group; never stretch a row to fill it, never center the canvas (it docks flush).
  (A narrow reading-column cap is the Detail/Configure rule, not List.)
- **Rail:** fixed **280px**, polymorphic (§5 rule 2) — same slot, never changes width, holds: a
  selected row's detail, a decision pane's properties, or a queue/view summary when nothing is
  selected. It is a WHITE panel that **floats** beside the canvas (`bg-background`, `rounded-frame`,
  hairline border, faint resting shadow), separated from the canvas by the shell's `gap-2` seam (its
  mobile <1024px drawer keeps its overlay shadow). **RESOLVED — the rail appears ONLY on screens with real per-row
  detail (Approvals, Runs, Agents, Checkpoints, Reversals); Costs is full-width. Consistency means
  the rail is *identical when it appears*, not that it always appears.**
- **Gutter + seam + status strip:** the `p-2` gutter floats the white panels on the grey ground; `gap-2`
  is the seam between the canvas and the rail; `pb-10` shortens the canvas + rail so the slim status strip
  (bottom-left "?" help, bottom-right Ask warg) clears below them.
- **Settings is a sidebar TAKEOVER (Linear's settings model), not a Level-2 panel:** under
  `/console/settings` the product Rail is **replaced** by a single Settings sidebar (`SettingsSidebar` in
  `layout.tsx`) — a quiet "Back to app" row that returns to the last product page (remembered in
  `sessionStorage`), the `WorkspaceSwitcher` identity, then the grouped settings nav (Account / Workspace
  / Team). Two tiers only: sidebar + content. There is no third panel and no `⌘.` collapse here. The
  content canvas has no top toolbar — each settings page owns its title via `PageHeader`.

### 1.3 Elevation (luminance first — DESIGN §6)
The nav + grey ground are one chrome (`bg-shell-ground`); the content canvas + rail are WHITE
(`bg-background`) panels that **float** on it with a **soft, diffuse resting shadow** (Linear's gentle
lift — `0_2px_10px_-4px / 0.08` + `0_1px_3px_-1px / 0.04`, NOT a tight `0_1px_2px` card line) + `rounded-frame`
— the one allowed resting shadow. Stronger elevation is reserved for things that float ABOVE the plane:
raised `bg-card` (menus, modals) and true overlays (modal, sheet, popover, the Ask panel, the
collapsed/hover-nav overlay) carry the soft overlay shadow. Inside a panel: hairline + surface contrast,
no shadow.

### 1.4 Known frame violations to fix (found in app/console/layout.tsx)
- **Line ~309:** nav group labels are `text-[11px] uppercase tracking-wider` — an ALL-CAPS tracked
  label, the exact pattern DESIGN §7 BANS. Change to sentence-case, quiet (the §3 SectionLabel
  treatment), or remove if the grouping is self-evident.
- **Line ~543:** a second uppercase tracked tag chip — same fix.
- Raw radius literals throughout — migrate to the §1.1 tokens.

---

## 2. Composition decision tree (WHEN to use WHAT)

The missing layer. Every screen is built from these patterns — never invented per-screen. This is
how the console stays one coherent thing (the "say global facts once / right-size to data" rules,
applied to layout choice itself).

| You have… | Use… | Why / source |
|---|---|---|
| 3–6 headline numbers (totals, counts) | **stat strip** — numbers on the page ground, label above, no boxed cards | KPI row, LINEAR/DESIGN; box-per-stat is slop |
| a time-series (cost, activity over time) | **chart + the 24h/7d/30d range control** (toolbar right-cluster) | DESIGN §8 ranges; range drives real server filtering |
| a list of entities (runs, events, agents, checkpoints) | **Row list** (the grammar) — identity + property chips, wash affordance | PRIMITIVES Row |
| entities that share global facts | **grouped Row list** — globals once in the header, instance rows show only what varies | the Approvals pattern, proven |
| exactly one entity | a **summary** (a few label→value lines), NOT a table-with-headers | right-size to data (S8) |
| a held human decision (approve/deny/reverse) | the **decision surface** — list + decide-with-context pane (rail or split) | DESIGN §4 decision surface |
| properties of a selected thing | the **polymorphic rail** — one repeating label→value row grammar | §4 below |
| absence / empty | **quiet text on the page ground** (label + muted line), never a boxed empty state | DESIGN §8 empty |
| an action on an object | **co-locate** it with the object (row action, group-header action), never a global toolbar | LINEAR §5 rule 3 |

Rule of thumb: **the heavier the chrome, the more data it must earn.** A table earns headers only at
2+ rows; a card earns a border only if it genuinely floats or contains; a chart earns space only if
the shape of the data matters.

---

## 3. Information hierarchy (size / position / why)

- **The story number leads.** Each screen has ONE thing it's about (Costs → total spend; Approvals →
  the held decision; Runs → integrity). That element is largest / first / foreground. Everything else
  is subordinate (DESIGN §3 four tiers).
- **Four text tiers, always** — foreground (the answer) / secondary (body) / muted (support) / faint
  (meta). Never a flat single grey.
- **Loudness rationed** (LINEAR §5 rule 7): ~1 primary (indigo) action + 1 active nav row per screen.
  If two things are loud, neither leads.
- **Grey builds structure; color is information.** Status color only on status (StatusGlyph), indigo
  only on active/primary/focus/link.
- **Reading order = nav (where am I) → story number (what matters) → list/detail (the specifics) →
  rail (context/actions).** Left-to-right, top-to-bottom; the eye should never hunt.

---

## 4. The polymorphic rail (one slot, three payloads)

The right rail is ONE fixed-width slot (§1.2) that changes payload, never width or position (so the
spatial model is stable across screens — NicelyDone master-detail study):

1. **Nothing selected** → a **view/queue summary**: orient the user before they dive in. e.g.
   Approvals idle rail = "27 held · 1 agent · 1 rule · $45–$110 · oldest 18d". Runs idle = filter/view
   summary. `[CONFIRM]` per screen.
2. **A row selected** → that entity's **detail + co-located actions**, as a repeating label→value row
   grammar (same on every screen — learn once).
3. **A decision pending** (Approvals/Reversals) → the **decide-with-context pane** (DESIGN §4): why it
   stopped, blast radius, fixable/irreversible, actor trust, reasoning — dual-register, Approve
   (primary) / Deny (danger).

On <1024px the rail becomes a drawer (DESIGN §8 responsive); the master list stays.

---

## 5. Tenancy / what the nav represents (resolve "PROD")

The nav currently shows `Loom & Co  PROD`. Per the Linear workspace-switcher we studied (FORENSICS
§8), the switcher shows **workspaces**, not environment badges — there is no "PROD" stamp in Linear.

**RESOLVED — remove the `PROD` badge.** Verified there is **no environment concept in warg's
codebase** (only Node/runtime env vars — nothing user-facing, nothing per-workspace). So the badge
is cargo-culted dev-tooling decoration (slop). The nav shows just the **workspace name + switcher**
(Linear's model) — no stamp.

For the record, the rejected alternatives:
- If warg ever gains genuine **prod/staging per workspace**, the badge becomes a real, switchable
  selector (a Pill→Menu, like every other selector), not a decorative stamp. It does not today.
- For the demo recordings specifically, a customer name tagged "PROD" reads as either a real
  production deployment (crosses the honest-representation line) or as confusing. Another reason it's
  gone.

---

## 6. Per-screen blueprints (each composed on paper BEFORE code)

Each cites the §2 pattern it uses. `[CONFIRM]` = verify the data/actions before locking. Recompose
order: Approvals → Costs → Runs → Agents → Checkpoints → Reversals.

### Overview  (`/console`, the home) — SHIPPED (cockpit recompose)
- **Thesis:** the home is a COCKPIT, not a report. JOB: one glance answers "does anything need ME,
  and is everything else fine?" Composed as a wide two-column grid (`max-w-[1360px]`,
  `xl:grid-cols-[minmax(0,1fr)_296px]`) so the whole canvas works and nothing important lives below
  the fold; below `xl` the standing column stacks under the work column.
- **Identity:** workspace name + the ONE health sentence (the only alarm home — pending review count
  and tampered count as colored links; calm "All agents operating normally." otherwise). Nothing
  below voices an alarm twice.
- **LEFT — the work:** ① the act-from-home **decision queue** (top 3 held actions, real inline
  Approve/Deny against `/api/approvals`, dual-register rows: plain-language consequence leads, mono
  machine detail beneath; only rendered while something waits) → ② **ONE Activity organism** — the
  old chart/outcome/recent trio merged: a compact 56px trend (falls back to a calm baseline for
  degenerate distributions), a hairline **outcome strip** (distribution bar + inline nonzero legend),
  then the event **stream** (14 `ListRow`s, each deep-links to its event). The actor column shows
  only ≥2xl (the roster answers "who" elsewhere).
- **RIGHT — the standing:** grouped **fact rows** (Needs attention / Today / Trust: label + optional
  status dot left, neutral tabular value right, whole row a link with hover wash, `TermTooltip`
  hover-to-learn) → the **agents roster** (most recently active 5, `StatusGlyph` carries integrity
  pre-attentively, deep-links to the agent home) → **top actions** (4 quiet proportion bars).
- **Empty workspace:** zero agents ⇒ NO dashboard of zeros. A centered **connect hero** owns the
  canvas: one headline, the three doors (Gateway / MCP / SDK) as rows deep-linking to
  `/settings/connect?path=…`, one quickstart link (plain `<a>`, cross-zone). Disappears at the
  first agent.
- **Liveness:** Supabase Realtime on `events` + 8s poll fallback; skeletons, never spinners; no
  "Live" pill — the numbers updating IS the signal. Footer keeps the events-today count + the
  atomic-append honesty chip.

### Approvals  (the live demo of the thesis — do first)
- **Pattern:** decision surface = grouped Row list (left) + decide-with-context rail (right).
- **Story number:** the held queue ("27 actions waiting · oldest 18d").
- **List:** grouped by agent+action+rule (globals once in header: count, value range, the rule, one
  trust chip); instance rows stripped to varying amount + age. StatusGlyph = held/pending.
- **Rail:** idle → queue summary; row selected → the decide pane (why stopped / if approved / if wrong
  → fixable-or-not in plain language / agent trust / reasoning). Approve = primary, Deny = danger.
- **Co-located actions:** Approve/Deny live in the rail with the selected item.
- **Bulk clearing (SHIPPED, the deliberate pass):** rows carry a hover-reveal checkbox; any tick
  floats the bottom-center bulk bar ("N selected · ✕ │ Deny · Approve", NumberFlow count) which
  decides the whole selection through the same per-event endpoint — no new decision semantics.
  The idle rail's "one agent, one rule" insight is actionable: "select all N" ticks the queue and
  hands off to the bar. The pending count ("27 pending", "27 actions waiting") is NumberFlow —
  it drains digit by digit as decisions land.

### Costs  (already largely right — light recompose)
- **Pattern:** stat strip + chart-with-range + grouped/Row breakdowns.
- **Story number:** total spend (display size, foreground, leads).
- Stat strip (total / tokens / calls / avg) on the page ground, no boxed cards.
- Chart + 24h/7d/30d range (default 30d), zero-filled, Inter window summary.
- By-agent / by-model → if one row each, **summary lines not tables** (right-size). Top runs → Row list.
- Empty states → quiet text, never boxes. Rail: not needed (no per-row detail) — or a cost summary `[CONFIRM]`.

### Runs  (RESOLVED — built)
- **Pattern:** Row list (+ rail detail on select). Right-sized to the data: a **flat newest-first
  list** (one agent today; the Row primitive groups by agent when there are several — a lone agent is
  no group, never a collapsible around one thing).
- **Story:** integrity (the loudest, only-rationed-color signal). Leading StatusGlyph carries
  clean-vs-broken pre-attentively; a tampered run adds ONE red property — "broke at step N" — leading
  the right cluster. A page of clean runs is calm green checks + grey. Red appears ONLY on the break.
- **Rows:** StatusGlyph (verified/tampered/pending) + identity that LEADS with what VARIES — the run's
  intent (the session goal; fallback `N-step run` when null, never empty/never the constant agent), Inter
  — NOT mono. The agent is a global fact: stated once in the idle rail when constant, and returns as a
  quiet secondary on the row only when more than one agent is loaded (say-globals-once) +
  props: the break chip (loud, tampered only) ahead of quiet steps · duration · cost · held/undos
  (non-zero only) · non-completed status · age. Counts/durations/amounts are Inter + tabular-nums (mono
  is for code only). No index, no chevron — the whole-row wash is the affordance; rows *select*.
- **Toolbar (tertiary):** `All / Tampered` Segmented + `AgentSelect`. Tampered filters the loaded runs
  on their already-computed `integrity.state` (honest real data; scoped to loaded pages until the
  backend filters integrity server-side). Agent is the real server-side `agent_id` param.
- **Rail (peek, not deep dive):** idle → run-set summary (runs · tampered · agents · oldest) + "Select
  a run to inspect its chain." Selected → fetch `/api/runs/[id]`, render header (integrity glyph +
  agent + goal) + plain integrity line + the **event timeline** (events as compact steps; the broken
  step marked in the danger token at exactly `verify.brokenAt`) + quiet facts (steps/duration/cost/
  agent). The heavy forensic surfaces — per-step detail (inline), causal **Graph** + **Reverse-run**
  (centered overlays), **Replay** (in place) — need the full canvas and stay on the `/[id]` page; the rail
  offers one `Open run →`. Do NOT shrink those into 280px.
- **Sticky selection (master-detail):** the selected run lives in the list URL (`/runs?run=<id>`, set via
  `router.replace`, read via `useSearchParams` behind a Suspense boundary), so it survives the drill-in to
  `/[id]` and the BACK trip — the row stays highlighted, the rail stays rendered, and the row scrolls back
  into view. The `[id]` page's own back link returns to `/runs?run=<id>` (not the bare list) so the
  in-page back path restores it too. Sticky until a different run is picked, not a transient peek.
- **Deep-dive `/runs/[id]` (FINALIZED — maximize page usage):** the whole flow gets the treatment, not just
  the index. Integrity verdict as PLAIN TEXT on the page ground (no boxed banner): intact → calm green glyph
  + "Chain intact · N steps verified"; tampered → loud red "Chain broke at step N". Actions (Graph / Replay /
  Reverse=danger) are proper Buttons in the header with room.
- **THE LAW — maximize page usage (the reason this is the reference template):** content fills its natural
  column (~1100px, left-docked); leftover width is calm space OUTSIDE the column — never a gap mid-row, never
  beside a narrow drawer. Detail lives IN the canvas (the Linear issue-screen principle: a built-in detail in
  one canvas, not a drawer that slides over and strands white). Destructive / width-hungry actions (Reverse,
  Graph) are CENTERED overlays. Inter for data, mono for code only, StatusGlyph carries integrity, red only
  at the break, one accent.
- **ONE full-width timeline (`ListView` → `ListRow` per step):** each row is **left-packed** — the trailing
  cluster FOLLOWS the description with normal spacing, it is NOT flung to the far edge with a void between
  (this overrides the default identity-left / props-far-right split). Order: StatusGlyph (integrity) · step n
  · plain-English description (Inter, the lead, truncates only when tight) · reversibility class (a quiet
  `PillLabel`: dot + neutral text; Irreversible reads neutral-grey, Compensable quiet) · time · tool token
  (mono) · "chain broke here" (red) on the broken step only. A continuous hairline behind the glyph column is
  the connector spine; the glyphs read as nodes on it. No card per step, no "Completed/Verified" pill on
  every row. There is exactly ONE list — the duplicate inline causal-node list is gone (Graph is an overlay).
- **Two-column canvas, ONE page (Linear issue-view model):** the deep-dive is a TWO-COLUMN surface — the
  step timeline fills the LEFT (`flex-1`), a **persistent detail column fills the RIGHT** (`w-[400px]`, fills
  height). It is NOT a bolted-on third tier: NO hard `border-l` divider — just a soft `bg-surface` zone wash
  so the detail reads as part of one continuous page. Reduced padding (`px-6`) keeps whitespace tight. Rows
  fill the width: plain-English lead (flex) on the left, a right-aligned metadata cluster (reversibility ·
  tool · per-step cost · time) packed to the edge. Below `lg` the right column drops and the detail expands
  inline under the active row (`lg:hidden`).
- **Step detail = plain-English first, JSON last (`StepPanel`):** the right panel reads like SENTENCES, not a
  JSON dump. Lead = `describeEvent()` (what the agent did, in prose) + `impactLine()` (the money/order wedge,
  mono). Then a slim integrity verdict line (Verified / Tampered + the break reason in red), model/tool
  reasoning when present, quiet facts (status · reversibility · time · cost/tokens), then **Received** /
  **Returned** as readable key→value rows with the **full JSON behind a "Show raw" toggle** — never raw JSON by
  default. Causal link (prev→hash) quiet at the foot. Idle (nothing selected) → a **run overview** (goal,
  steps/duration/cost/agent, the reversibility mix, a Replay button). The old `StepDetail`/`DetailJson` from
  `app/console/runs` is superseded here (kept exported for any legacy caller).
- **Replay = narrated playback (warg-specific):** Replay drives the SAME right panel as a sentence-by-sentence
  story — each step's `describeEvent()` reads as the playback narration. A quiet floating control bar pinned
  bottom-center (Prev / Play / Next + "step n / N" + exit), a thin accent progress bar atop the right panel,
  the active row washed + scrolled into view, ~2.2s a step so the prose is readable. Exiting leaves the last
  step selected (the panel stays useful), not a blank timeline.
- **Reverse = centered modal:** destructive confirm in a centered `Dialog` over the canvas (radius-surface,
  overlay shadow, dimmed backdrop) — symmetric, no stranded edge. Reuses the real reverse machinery
  (`ReverseRunBody`, presentation-agnostic so the legacy Sheet view still wraps the same body); dual-register
  kept (reverse-causal-order, "N steps will be reversed", per-step Compensable/Irreversible with the
  past-pivot point-of-no-return, inverse `→` lines in mono; Cancel neutral + Reverse N steps danger).
- **Graph = polished node-link diagram, centered overlay (`CausalDiagram`):** console-only (marketing keeps
  `CausalGraphView`). Steps are clean node CARDS on a connector spine; smooth bezier arcs in the left gutter
  draw each dependency (greedy lane assignment so they never overlap, arrowheads point to the dependent step);
  the linking entity is named on the card ("needs order 1005"); the **point of no return** is a labelled lane;
  a legend names the reversibility colors; one calm sentence explains it. Reversibility uses its color scale
  (SVG fill via CSS vars). Reads top-to-bottom, professional, not the old arc-gutter noise.

### Activity  (RESOLVED — built; Runs-template recompose)
- **Pattern:** Row list (+ rail detail on select) — the flat event stream. There is **no "by run" view**:
  runs are their own first-class page, so the old `All events / By run` toggle and the dead
  `RunsList`/`RunTimeline` it rendered are GONE from Activity; an event links to its run via `Open run →`.
- **Story:** integrity is the one rationed color (DESIGN §2). The leading StatusGlyph carries
  verified-vs-tampered; a tampered event adds the one red property. A calm green stream; a tampered event
  jumps out pre-attentively. Status (blocked/failed) is a quiet grey prop, never a filled/colored pill.
- **Rows (`ListView` → `ListRow`, no grid/index/chevron, whole-row wash):** StatusGlyph (integrity:
  `false→tampered`, `true→verified`, unknown→pending) + identity LEADS with `summarize(e)` (the
  plain-English action — what VARIES — Inter, truncates) + props: the `tampered` chip (loud, broken only)
  ahead of quiet actor (`agent_id`, rendered **System** for `__governance__`; shown only when NOT
  agent-scoped — say-globals-once) · `action_type` (mono — code) · cost · non-completed status · age.
  Inter + tabular-nums; mono for code only.
- **Toolbar (tertiary, on the canvas):** debounced **search** (debounce lives INSIDE the box, ~250ms, so a
  keystroke never re-renders the list) + the Integrity `Any/Verified/Tampered` **Segmented** (the core
  triage) + ONE Time **Segmented** + a single **Filter** pill → `MenuPopover` (the `Menu` primitive:
  type-to-filter + grouped `check` items + a count badge) folding Agent / Action type / Status. Export +
  Refresh on the right. **Filter split:** every category + search + time is **server-side** (`/api/events`);
  **Integrity is the ONLY client-side filter** (a recomputed `/api/verify` verdict, not a DB column — it
  refines the loaded page). All state is mirrored into the URL (shareable). Slim footer keeps
  count/pagination + the tampered roll-up (the one loud signal) — **no "Live" pill** (demonstrate, don't
  narrate: current data is the proof).
- **Rail (peek):** idle → activity / **integrity** summary (the one rationed-red figure "N of M failed
  verification" + agents + span + "Select an event to inspect it.") — events only, **never runs**. Selected →
  the event detail: integrity glyph + `describeEvent()` (plain English) + actor
  (System) + quiet facts (when/actor/action/tool/status/cost) + `hash`/`prev_hash` (mono, **wraps** never
  scrolls) + reasoning; one `Open run →` to the run's deep dive. The heavy forensics (reverse/undo, full
  evidence, open-rule) are NOT duplicated at 280px — they live on the run page. The `EvidencePanel` sheet is
  no longer the selection target here (kept for marketing).
- **Sticky selection (master-detail):** `/monitor/events?event=<id>` (`router.replace`, `useSearchParams`
  behind Suspense) — row washed + rail rendered + scrolled into view; survives back-nav. `events-view.tsx`
  is shared with the agent-scoped view (`fixedAgentId`); marketing keeps the `events-table.tsx` cells.

### Agents  (RESOLVED — built; Runs-template recompose)
- **Pattern:** Row list (+ rail peek on select). A **flat list** that handles 1..N (a lone agent is no
  group, never a 1-row table). `__governance__` is filtered out by the API.
- **Story:** per-agent integrity (tampered count) + trust tier. Leading StatusGlyph carries
  verified/tampered/checking; a tampered agent adds the one red property ("N tampered"). Red only there.
- **Rows:** StatusGlyph (integrity) + `agent_id` (mono — it's an identifier) + props: the `N tampered` chip
  (loud, broken only) ahead of quiet trust **tier** · runs (`sessions`) · events (`total`) · blocked
  (non-zero) · last-active age. Inter + tabular-nums.
- **Toolbar (tertiary):** title + count + `All / Tampered` Segmented (the integrity triage) + Refresh. The
  old boxed footer is dropped — the idle rail carries the set summary (Runs pattern).
- **Data (existing GETs only — no invented fields):** `/api/agents` (counts + recomputed integrity) joined
  with the trust **tier** from `/api/governance/trust` (one batch call, by `agent_id`); **cost** from
  `/api/costs?agent_id` fetched in the rail on select.
- **Rail (peek):** idle → agent-set summary (agents · tampered · events · runs) + "Select an agent to
  inspect it." Selected → integrity verdict (tampered breakdown) + trust tier (suspended / recent
  incidents) + quiet facts (events / runs / cost / blocked / failed / last-active) + one `Open agent →` to
  `/monitor/agents/[agentId]` (the rich home: rules, trust history, recent runs/activity) — NOT duplicated
  at 280px. Marketing keeps the `agent-table.tsx` cells.
- **Sticky selection (master-detail):** `/monitor/agents?agent=<id>` — same pattern as Runs; row stays
  washed, rail stays rendered, scrolls into view, survives the drill-in to `[agentId]` and BACK (the
  `[agentId]` page's back link returns to `/monitor/agents?agent=<id>`, which re-selects + scrolls into view).

### Agent detail `/monitor/agents/[agentId]`  (RESOLVED — built; recomposed off the boxed cards)
- **Thesis:** JOB inspect one agent's standing; ANSWER its integrity + trust tier + what governs it; NEXT
  manage rules/tiers or open its runs; SUPPRESS raw detail. Everything sits on the page ground — **no
  bordered cards** anywhere (the boxed-Overview look is gone).
- **Header (no box):** agent name (Inter) + the one loud `N tampered` (red, integrity only) or a calm
  StatusGlyph + "Verified" + last-active.
- **Stat strip (borderless):** Events / Runs / Cost / Tokens / Blocked — number over label on the page
  ground, each the deep-link it always was; Blocked keeps a status dot when non-zero.
- **Sections (page ground, `SectionLabel` + flowing `ListRow`s, no card, no per-row divider):** Rules
  affecting this agent (`RuleSentence` + `OutcomeBadge` — the rule's *effect*, not a status pill) · Trust tier
  (tier chip + suspended/incidents/time + history rows) · **Recent runs** (rows LINK to the run deep-dive
  `/monitor/runs/<session_id>` — never rebuild run UI; this is the agent's own runs, correct here, unlike
  Activity) · Recent activity (status→glyph, not a pill). Inter for data; mono only for code (rule
  expressions, timestamp keys). Fills the canvas (`max-w-[1080px]`).

### Checkpoints  (`/console/integrity`, nav "Checkpoints") — SHIPPED
- **Pattern:** constants-once banner + Row list + verify rail (fixes the 12-identical-rows monotony).
- **Naming:** page title = **Checkpoints** (was "Integrity"); the nav SECTION group stays "Integrity".
- Global constants stated **once** on the page ground, NOT per row: the **Signing key** section (the
  Ed25519 key in a `CodeBlock` + the kept "Verify them without trusting warg" explainer) and the
  anchoring-method / honesty line ("No external anchor is configured…", verbatim).
- Rows (`ListView`/`ListRow` + StatusGlyph): lead with the **varying** field (timestamp, Inter);
  StatusGlyph `verified` on every row (signed = intact → a calm column = "the chain verifies"); props =
  root_hash segment (mono) · N sessions · N events. The `anchored/internal` chip appears **only when an
  anchor is configured** (otherwise it's a constant → banner, not stamped per row).
- **Verify rail** (sticky `?checkpoint=`, an *additive, sanctioned* surface): selecting a checkpoint shows
  the full cryptographic material — the full `root_hash`, the Ed25519 `signature`, the `key_id` — each
  mono + copyable (a quiet ghost copy icon), so anyone can re-verify independently (the "verify without
  trusting warg" promise made real; these fields are NOT shown elsewhere). Idle rail → chain summary
  (count · all signed & intact · anchored breakdown · span) + "Select a checkpoint to verify it."
- Files: `integrity/page.tsx` (rewritten), `integrity/checkpoint-rail.tsx` (new). `integrity-bits.tsx`
  (CodeBlock, fmtCheckpointTime) is shared with marketing → reused untouched.

### Reversals  (`/console/reversibility`, nav "Reversals") — SHIPPED (untangle landed)
- **Pattern:** the **log leads** (Row list of what got reversed) + a **taxonomy reference** section below
  + a reversal detail rail. The two jobs are split: activity (log) is the headline; reference (taxonomy)
  is secondary.
- **Naming:** page title = **Reversals** (was "Reversibility"), aligned with the nav item; the nav SECTION
  group stays "Reversibility".
- **Log rows** (custom selectable row — flowing/edge-anchored grammar; a clickable row can't legally nest
  anchors, so it's a div selector with stop-propagation links): StatusGlyph (`reversed` when settled) +
  lead = what was reversed (original action, Inter, deep-links to its event) · props = compensating action
  (mono, e.g. `charge(args)`, deep-links to its event) · execution mode · age. The original↔compensating
  **deep-links are preserved** (the evidence trail); the rest of the row opens the rail.
- **Detail rail** (sticky `?reversal=`): original → compensating, when, actor (System for `__governance__`),
  execution mode, Applied yes/recorded-only, status, reasoning, and co-located deep-links (Open run / Open
  original event / Open compensating event). Idle rail → reversals summary (count · executed vs
  recorded-only · span) + "Select a reversal to inspect it." (No "value reversed" — not in the data.)
- **Taxonomy (reference, below the log), de-boxed:** the kept metrics recomposed borderless (`% reversible`
  + `% execution coverage`), then `ListGroupHeader` per class (label + count + COPY description, with
  `N/M executable` folded into the reversible/compensable headers) → member `ListRow`s `action_type →
  inverse_action` (mono). No `ClassCard` grid. The class is stated once per group, not per row.
- **Edit classification** drawer kept as-is. Files: `reversibility/page.tsx` (rewritten),
  `reversibility/reversal-rail.tsx` (new). `rev-bits.tsx` (helpers/types) shared with marketing → reused
  untouched; `rules-drawer.tsx` unchanged.

### Governance: Rules / Rule activity / Trust tiers: SHIPPED (List + rail)
All three pages ditched their project-start design (column grids, drag-column, sparkline columns, colored
banner, footer strips, the boxed table) and were rebuilt to the signed-off **List + rail** blueprint, the same
third tier as Runs / Reversals / Checkpoints: **flowing rows on the page ground** (no card, no per-row divider,
edge-anchored props, whole-row wash), a quiet `px-8` toolbar with the count beside the title, a
`max-w-[1040px] px-8 py-7` canvas, and a **`ConsoleRail`** that opens on select with **sticky `?...=` URL
selection** (Suspense + `useSearchParams`, accent wash, `scrollIntoView`). The console rows are **built from
primitives**; the marketing shared components (`RuleRow`, `FiringCells`/`FIRING_GRID`, `AgentRow`/`TierCard`) are
**left untouched** for the product showcases. Every governance + costs source file is **em-dash free**.
- **The cross-cutting verdict chip, `OutcomeBadge` = quiet `PillLabel`** (`rules/shared.tsx`): a status DOT +
  neutral text, hairline, **no fill** (the banned filled status pill is gone). Dot hues distinct without fill:
  block=red, require_approval=**amber**, alert=indigo, allow=green, log=grey.
- **Rules (`/console/governance/rules`).** The row is a clean **selectable sentence** (`?rule=`): a quiet
  hover-only **drag handle** (reorder/priority), the rule as one de-boxed `RuleLine` (unboxed inline mono, no
  grey code chips, no inline verdict), the verdict as an edge-anchored `OutcomeBadge`, and a quiet "Off" marker
  when disabled. **Everything heavier moves into the rail** (`rule-rail.tsx`): the conditions spelled out, scope,
  priority, the enforcement facts + the `Sparkline` (the trend belongs in the detail, never on every row), and
  the actions (Edit opens the `RuleDrawer`, Duplicate, Delete, plus the enable Toggle). Idle rail: count, active,
  fired-this-week. `RuleDrawer` kept as the editor; all mutations (POST/PATCH/DELETE/reorder) preserved.
- **Rule activity (`/console/governance/rules/activity`).** A toolbar **tab beside Rules** (`GovTabs` in
  `rules/shared.tsx`) — authoring a rule and proving it fires are one job, so it is not a separate nav
  destination (old `/governance/activity` route redirects). Read-only log as flowing `ListRow`s that **select** into
  the rail (`?firing=`, composite `rule_id:event_id`). Identity leads with `rule_label` + the matched condition
  beneath (mono `field op threshold · obs N`); props = agent (mono), action (mono), verdict `PillLabel`, time.
  The rail (`firing-rail.tsx`) shows the matched condition with the observed value and the "Open triggering
  event" deep-link. Idle rail: caught count, verdict breakdown, span. Quiet `Segmented` verdict filter kept.
- **Trust tiers (`/console/governance/tiers`).** Reference above, list below, all de-boxed under `SectionLabel`s:
  - **Tier definitions** + **warg-native conditions** = de-boxed reference lists, stated once.
  - **Agents** = flowing **selectable** rows (`?agent=`), no column grid, no header, **no inline controls**.
    Identity: `StatusGlyph` carries standing (suspended→tampered, breaker→blocked, eligible/clean→verified) +
    `agent_id` with the standing gloss beneath (incident count the one **red** signal); props = events, tier
    `PillLabel`. **All controls move into the rail** (`tier-rail.tsx`): tier, time-in-tier, incidents, the
    breaker/suggestion reasoning, the fail-mode select, and promote/demote/suspend/reinstate. Idle rail: tier
    distribution + eligible/breaker counts. All mutations preserved exactly (POST `/api/governance/trust`).
- **Exports preserved** (marketing imports intact, components unchanged): `GuardRule`, `RuleRow`, `RuleStats`,
  `Sparkline`, `OutcomeBadge`, `RuleSentence`, `OP_GLYPH`, `OUTCOME_META`, `Firing`, `FiringCells`,
  `FiringHeader`, `FIRING_GRID`, `fmtFiring`, `AgentRow`, `TierCard`, `TIERS_GRID`, `TIER_TONE`, `TIER_DOT`,
  `AgentTrust`.
- **Costs (`/console/monitor/costs`).** Aligned to the system: `px-8` toolbar (grey background dropped), the
  bespoke range buttons swapped for the `Segmented` primitive, the refresh button matched to the ghost style,
  `max-w-[1040px] px-8 py-7` canvas, and the em-dash placeholder removed. Data contract and chart untouched.

### Settings: SHIPPED (Linear's single-column settings model)
Settings is a **sidebar takeover** (§1.2): the product Rail is replaced by `SettingsSidebar` (Back to app +
`WorkspaceSwitcher` + grouped nav), two tiers only, no top toolbar. Every page follows ONE pattern, owned by
`settings/ui.tsx`:
- **Centered ~720px column** (`ScaffoldContainer`, `max-w-[720px]`). One palette with the console — the canvas
  is `bg-background` (#FCFCFD) and each card is `bg-card` (#FFFFFF), so the card lifts off the canvas with **no
  third grey**. Hairlines stay `border` (#E8E9EC), softened to `border/70` for inner row dividers. Accent
  `#5B5BD6` for toggles-on / primary / links. (The earlier two-column "left rail beside the card" model and the
  1100px width are retired.)
- **One card PER SECTION, heading ABOVE the card** (`ScaffoldSection` / `Section`): a small `font-semibold`
  section heading + grey description, then a single rounded card. Never a heading as a left column.
- **56px breathing rows** (`StateRow` / `SettingRow`, `min-h-[56px]`): bold label + grey description left,
  control right, a hairline between rows from the card's `divide-y`.
- **Tables for dense matrices** (Billing usage + invoices) and a **red-bordered card for the danger zone**
  (General → Delete workspace).
- **Doors, two pages, two directions** (inbound and outbound are distinct destinations, never one grid):
  - **Connect agents (`/console/settings/connect`, inbound):** how agents reach warg. The `ConnectTabs`
    activation flow — a method selector (Gateway / MCP / SDK) over a numbered stepper that ends listening for
    the first governed request. An activation journey, allowed to break the section-list pattern. `?path=`
    deep-links a method.
  - **Integrations (`/console/settings/connectors`, outbound):** where warg sends evidence, asks approval, and
    acts back on the world to reverse an action. The universal "Any MCP server" featured card + the grouped
    category grid + the config drawers/OAuth round-trip (unchanged). Route stays `/connectors` because the
    OAuth connect/callback lands here (`?connect=`, `?connected=`, `?error=`).
- **AI & Agents (`/console/settings/agents`)** is the agent's config home (§1.2 seam 2): identity card + reserved
  Skills / Automations.
- **Pages & data reality:** real — General, Appearance, API keys (+ "Clear unused"), Security
  (Access/Redaction/Custom patterns), Connect agents, Integrations (whose catalog's "Compensation webhook" card
  is the webhook home — the old standalone Webhooks page redirects here; `/api/compensation-endpoints`), Evidence bundles
  (`/api/export`, reuses `ExportSheet`). Honest stubs (no API yet) — Members, Billing (table-led shell, no
  fabricated numbers), Audit log (links to live Activity + Integrity trails), Notifications (links to Slack
  approvals). No data/API/semantics changed. Marketing exports (`@/components/marketing/brand-marks`) untouched.

---

## 7. Recomposition rules (how step 4 runs)
1. **Blueprint approved here first** (this doc), then code. No produce-then-iterate.
2. One screen per pass, audit-gated (plan → approve → build → screenshot → sign-off → next).
3. Each screen is a **thin composition of primitives** — if a screen needs bespoke styling, the need
   belongs in a primitive or the blueprint is wrong.
4. **RESOLVED — frame fixes (radius scale, nav caps-labels, PROD removal, the rail slot) land as
   their own gated step — screenshotted and signed off — BEFORE the first screen,** since every
   screen sits in the frame.
5. After each screen ships, sync any spec drift back into the docs (the standing rule).

## 8. Console-wide craft pass (Jul 2026) — SHIPPED

A page-by-page screenshot audit against PRIMITIVES/DESIGN + the interface-design & typeset
skills. What it corrected (each is a standing rule, not a one-off):

- **Durations roll up.** `fmtDuration` never emits "18702m 32s": past an hour it reads
  "1h 26m", past two days "13 days". A long-lived session is a fact, not a wall of minutes.
- **Status is never a filled block.** The last filled status chips (Approvals group-header
  "N tampered", the agents IntegrityRollup, the Activity footer roll-up) became dot/icon +
  colored text — presence from weight and hue, per the Pill doctrine.
- **No stamped micro-labels in toolbars.** The Activity filter-row labels (Integrity / Time /
  Filters) dropped the all-caps + tracking treatment for quiet 12px sentence case. (Tiny
  kickers inside detail panels and true table headers keep theirs — different genre.)
- **Axis ticks are landmarks, not readings.** `TrendChart` takes `formatTick` separate from
  the tooltip's `formatValue`; Costs plots "$0.80", not "$0.8000" (`fmtUsdAxis`).
- **Numbers beside lifetime counts state their window.** Agent detail fetches costs with
  `range=30d` and labels the stats "Cost · 30d / Tokens · 30d" — the API's 24h default read
  "$0 beside 725 events", which looks broken, not quiet.
- **The Overview stream shows status only when it deviates.** Completed rows carry no pill;
  the outcome strip above already totals the mix.
- **Loading states never fabricate zeros.** Reversals' "0% reversible" during load is gone —
  the stats render only once real data exists ("—" when truly empty).
- **Global text-wrap:** headings `balance`, paragraphs `pretty` (globals.css).

## 9. Type & temperature revamp (Jul 2026) — SHIPPED

The clean-B2B register (Attio/Claude/Notion): warm paper, one drawn-for-UI family, mono rationed
to literal code. Token-level, so it propagates everywhere:

- **Family:** Inter + JetBrains Mono → **Geist Sans + Geist Mono** (the `geist` package,
  self-hosted; docs zone matches). globals.css bridges `--font-geist-*` onto the app's
  `--font-sans`/`--font-mono` tokens; Inter's `cv…` feature compensations removed.
- **Warm neutrals:** the whole grey ladder moved from blue-grey to warm paper at the SAME
  luminances (base #FCFCFB, chrome #F8F7F5, inset #F2F1EE, shell #EEECE8, hairlines
  #E9E8E4/#D9D7D2; the four text tiers warmed to match, e.g. muted #8F8D87). Elevation
  relationships unchanged. Older blueprint sections that say "Inter" mean "the sans" —
  Geist now.
- **Mono diet enforced where it had drifted:** timestamps, agent names, counts and stat
  values are sans + tabular-nums everywhere (Overview stream/facts/roster, agents list,
  agent-detail runs, rule-activity rows, the Activity breadcrumb). Mono remains ONLY on
  literal code: action/tool tokens, rule expressions, keys, hashes, model ids.

## 10. The expressive layer (Jul 2026) — SHIPPED

Doctrine extension (PRIMITIVES.md §expressive layer): identity color + discrete-property motion,
layered BESIDE the rationed-loudness rules, never instead of them.

- **Tag primitive** (`components/console/tag.tsx`): action types render as hue-coded pastel tags
  (plate/ink pairs, FNV-1a-deterministic hue per token) on Overview stream, Activity rows, and
  agent-detail recent activity. One tag per row; status hues never used for identity.
- **`.rail-reveal`** (globals.css): the right rail's `hidden lg:flex` replaced with a pure-CSS
  display transition (`allow-discrete` + `@starting-style`) — resizing fades the rail instead of
  popping it. Every future responsive show/hide uses this idiom.
- **`.ui-enter`**: mount-time fade+rise via `@starting-style` (first use: the "Needs your
  decision" queue appearing on Overview). No keyframes, honors reduced motion. Named apart
  from the pre-existing `.ui-reveal` grid-rows collapse utility.
- **Connect-hero doors** get plate-tinted duotone icon tiles (indigo/sky/mint) — identity color as
  illustration, the onboarding-checklist idiom from the Conduit reference.

## 11. THE WORKBENCH — shell v2 (Jul 2026) — SHIPPED, supersedes §1's shell

Full layout revamp (tech preserved, frontend grammar replaced). The floating-panels-on-grey-ground
idiom is RETIRED: no more shell-ground gutter, rounded-frame canvas, resting shadows, or status
strip. The app is **one continuous white surface with hairline pane dividers** (the Attio/Conduit
register). `app/console/layout.tsx` is the source of truth.

- **Icon rail (56px, full height).** Chrome (`bg-surface`) with a hairline right edge. Workspace
  avatar at the crown (links home; tooltip names it), icon-only destinations below in
  hairline-separated groups (Home │ Activity/Runs/Approvals/Agents/Costs │ Rules/Tiers │
  Reversals/Integrity), help + Settings pinned at the foot. No labeled resting state, no
  expand-on-hover — names live in tooltips, the breadcrumb, and ⌘K. Approvals carries a live
  count DOT (a 56px rail carries signals, not figures).
- **Top bar (48px).** Spans the content column, hairline below. Left: workspace switcher (the
  named identity + menu) followed by a breadcrumb (`/ Section / Page`) — the ONE place the
  current location is spelled out. Right: the global search pill ("Search or jump to… ⌘K") — a
  visible affordance, not a hidden shortcut. Collapses to an icon below `md`.
- **Canvas.** White, square, fills everything else. Pages keep their own toolbars/footers.
  Overview drops its page toolbar entirely (the top bar already locates you).
- **Panes, not floats.** The right rail (300px) and the settings nav (220px) join the canvas with
  `border-l`/`border-r` hairlines — never rounded, never shadowed, never overlaying. The rail
  keeps its `.rail-reveal` breakpoint fade.
- **Settings is a place, not a takeover.** The icon rail stays put under `/console/settings`;
  the 220px settings pane (Back to app + grouped nav) slides in beside it. Crossing into
  settings no longer swaps the primary nav.
- **Sidebar modes retired.** Appearance's Expanded/Hover/Collapsed sidebar setting is gone (the
  pref provider survives for Reduce motion). Ask warg stays as the bottom-right overlay.

## 12. PAGE REGISTERS — the per-page grammars (Jul 2026) — SHIPPED

The shell revamp (§11) replaced the chrome; this pass replaced the PAGES. The old "flowing rows on
the page ground" register is retired as the default — each page now composes one of four registers
lifted from the references (Attio record pages, the Conduit inbox, the Ace Studio table). Only the
primitives (Button, Tag, StatusGlyph, PillLabel, Skeleton, charts) are inherited.

- **RECORD HOME (`/console`).** A stack of bordered cards on the canvas, top to bottom:
  **Highlights** (four metric cards — label + icon, one big number, one quiet qualifier; the whole
  card deep-links; status hue only where the number IS the deviation, otherwise on the qualifier) →
  **Metrics** (two chart cards: Activity as accent BARS via `BarTrendChart`, Spend as a line; each
  header carries the stat + its window) → the **decision queue card** (only when something is held)
  → the floor: **Latest activity** beside **Agents / Top actions**. Cards are `rounded-surface
  border border-border bg-card`, rows inside split by `divide-y` — the border does the grouping,
  no shadows. Stream rows lead with the event's **StatusGlyph** (semantic), NEVER an avatar-like
  tile — agents are not people; a saturated colored monogram reads as a fake profile picture
  (rejected). Where an agent identity tile is genuinely needed (agents table, record profile),
  `AgentMark` is a QUIET neutral tile: faint wash, hairline ring, initial in ink — no costume color.
- **RECORD PROFILE (`/console/monitor/agents/[id]`).** The Linear issue-detail anatomy
  (nicelydone: page_issue-detail-properties-rail): **content leads on the left** — quiet mark +
  the agent name as the page H1 with the integrity verdict beside it, then tabs (Overview │
  Activity │ Governance; accent underline carries selection) — and a **280px properties rail on
  the RIGHT** (hairline-left, same side as every other console rail). The rail is SECTIONED like
  Linear's ("Properties" tier/in-tier/incidents · "Stats" runs/events/blocked/last-active ·
  "Identifier" mono id chip that copies with a quiet toast), never one flat fact table. Overview
  = highlight cards + the agent's bar chart + recent runs card; Governance = tier card + rules
  card. The rail answers "what IS this"; the tabs answer "what did it do / what governs it".
- **DATA TABLE (`/console/monitor/agents`).** A real numbered table: sticky quiet header row on
  `bg-surface`, `#` index column, identity cell (mark + name), **tier as an explicit-hue Tag**
  (ordered ladder: principal→indigo, trusted→mint, supervised→amber, untrusted→rose), integrity as
  glyph + word, right-aligned numerics, relative age. The row is the selection affordance (peek
  rail); zero-values render as "—", never "0". Numeric headers SORT (click: desc → asc → off,
  caret only on the active column) — a data table earns real column sorting; identity/tier
  columns stay unsorted landmarks.
- **RUN DETAIL (`/console/monitor/runs/[id]`)** carries the TRACE read: each timeline row shows
  the **gap since the previous step** ("+3s", "+1h 26m"; sub-second gaps stay silent) beside the
  clock, and the idle overview names the **longest wait** ("1h 26m · before step 9") — where the
  run actually spent its time. Keyboard: ↓/j next step, ↑/k previous, Esc clears (the Linear
  issue-nav gesture).
- **INBOX (`/console/monitor/events`).** Three panes: a **190px QUEUES pane** (All events / Needs
  review / Blocked / Failed / Completed / Tampered — status dot + name + standing count from
  `limit=1` fetches) │ the stream │ the detail rail. A queue is a PRESET over the same filter
  state, so queues compose with search/time/facets; a single-status or bare-tampered filter lights
  its queue instead of spawning a chip (one home per concern — the Integrity segmented left the
  filter row, except in the pane-less agent-scoped view).
- **KEYBOARD TRIAGE IS CONSOLE-WIDE (`useListNav`).** Every list-and-rail surface speaks ONE
  gesture: ↓/j next row, ↑/k previous, Esc clears — Activity, Run detail, Approvals, Rules,
  Rule activity, Trust tiers, Reversals, Checkpoints. Suppressed while an input/dialog owns
  focus; the walk follows the FILTERED (visible) order. Approvals adds `x` (tick the active row
  for the bulk bar) and layers Esc: first clears the bulk selection, then the row. Approve/deny
  never get single-key shortcuts — decisions move money, they stay clicks.
- **REVERSALS (`/console/reversibility`)** answers TWO plain questions: "Undo history" (rows read
  as sentences — `<action> undone by <inverse>` · how it ran · when; the row does ONE thing:
  select) and "What can be undone" (the five policy classes fold into three human buckets —
  can be undone / nothing to undo / cannot be undone — led by one English summary sentence and a
  three-segment bar). No ratio stats; executability is stated per row ("runs via Stripe" /
  "recorded only"). The five-class taxonomy survives in the Classify-actions drawer, where policy
  is authored.
- **CHECKPOINTS (`/console/integrity`)** toolbar carries the schedule pulse: "N checkpoints ·
  next in ~2h" (from newest + 6h; says "overdue" honestly) — the is-the-cron-alive read without
  a chart.
- **Workspace mark contract:** the icon is ONE grapheme — `firstGrapheme()` clamps at render AND
  at save (Settings → General), so pasted words can't overflow the tile.

## 13. SHELL v3 + THE FRESH LADDER (Jul 2026) — SHIPPED, revises §11

Two corrections from review: the beige/warm ladder read dingy, and the all-square §11 surface read
boxy against the (rounded) references.

- **Chrome ground, floating rounded canvas.** The icon rail, top bar, and settings nav are CHROME:
  they sit borderless on the soft grey ground (`bg-surface`). All page content lives in ONE
  `rounded-frame` hairline-bordered panel (`bg-background`, faint lift shadow) with an 8px gutter —
  the Linear canvas idiom. Interior panes (right rail, queue panes, facts panes) still join with
  hairlines INSIDE the panel. §11's "no rounded frames, no shadows" is amended to exactly this one
  panel; everything inside stays hairline-divided.
- **Fresh neutrals.** The warm ladder is retired. Light: chrome `#F2F3F5` → canvas `#FBFBFC` →
  card `#FFFFFF`, borders `#E6E8EB`/`#D5D8DD`, cool graphite text (`#16181B`/`#4A4E55`/`#858B94`/
  `#B3B8C0`). Same luminance relationships, cooler temperature.
- **Radius up one notch.** frame 14 / surface 12 / control 8 (was 12/10/6) — the references all sit
  visibly rounder.
- **Home says hello, not the name twice.** The top bar's workspace switcher owns the name; the Home
  title is a time-of-day greeting. Any page repeating what the top bar already says is a bug.
- **Full-bleed pages.** Product pages have NO max-width cap: content fits the native screen width,
  with page padding (`px-8`) as the only margin. The one exception is Settings' 720px reading
  column (the Linear settings pattern). Density comes from the grid, not from a fence.
- **Identity appears ONCE.** The workspace mark lives only in the top bar's switcher. The rail
  carries no avatar crown — two marks side by side read as a doubled icon (a shipped bug, fixed).
- **Amber is banned from identity.** The pastel amber plate reads beige. Tag's hash pool and the
  tier ladder use cool hues only (indigo/mint/sky, rose reserved for explicit warnings). Amber
  survives ONLY as the semantic `--blocked` status color.

## 14. SHELL v4 — THE LINEAR SIDEBAR (Jul 2026) — SHIPPED, revises §13's chrome

Measured against the nicelydone Linear captures (grey-sidebar era): the 56px icon rail + global
top bar read cryptic and doubled-up. The chrome is now exactly Linear's:

- **Labeled sidebar (240px, chrome).** Workspace switcher + search icon on the h-12 header row
  (identity lives ONCE, here). Below: icon+label rows in NAMED collapsible groups — Home alone,
  then **Monitor** (Activity/Runs/Approvals/Agents/Costs), **Governance** (Rules/Trust tiers),
  **Evidence** (Reversals/Integrity). Approvals carries a live right-aligned COUNT in `--blocked`
  (Linear's "Triage 99+"), not a dot. Help + Settings are labeled rows pinned at the foot.
  Group carets are hover-revealed; open state persists per group (localStorage).
- **Sidebar modes are BACK (Appearance pref honored).** expanded (default) / collapsed (56px
  icon-only, tooltips, divider-separated groups, count becomes a dot) / hover (56px spacer whose
  sidebar OVERLAYS open to 240px on hover with a right hairline + lift shadow — layout never
  shifts).
- **The top bar is RETIRED.** Nothing sits between the ground and the panel: each page's own
  h-12 toolbar is the header (the breadcrumb's job is covered by the sidebar's active row +
  the page toolbar title). Search moved into the sidebar header (⌘K unchanged).
- **The status strip.** The canvas keeps its 8px gutter on three sides and a 40px bottom gutter —
  a strip of bare ground where **Ask warg + chat history** dock bottom-right (Linear's "Ask
  Linear" corner). They sit ON the ground, never overlapping page content (the old bottom-2
  overlay covered list rows — a shipped bug, fixed).
- **Settings swaps the sidebar's CONTENT, not the shell.** Under `/console/settings` the same
  240px column renders "Back to app" + the grouped settings nav (always expanded — labels ARE
  that nav). No second pane beside a rail anymore.
