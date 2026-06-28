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
| `radius-frame` | 12px | the content panel's top-left corner (the largest rounded container); top of the scale |
| `radius-surface` | 10px | genuine containers: side panel, floating menu, modal, code/diff chip |
| `radius-control` | 6px | buttons, inputs, segmented, pills-on-controls, the row wash |
| `radius-full` | 9999px | circles only: status dots, avatars, the workspace mark |

**Nesting law:** a child's radius is always ≤ its parent's, concentric. A chip (6) inside a panel
(10) inside the frame (12) nests cleanly. Never a larger radius inside a smaller one — that's the
corner-fighting that reads as amateur. Kill the orphan 4px and 7px values; map everything to the
four tokens. **LOCKED — 12/10/6/full is the scale and the nesting law (child ≤ parent) holds.**

### 1.2 The shell (three-zone, flat hairline-separated panels — measured from Linear's main app)
```
┌ nav ─────╷┌ content ───────────────────────┐┌ rail ─┐
│ 235px    ││ fluid (max-measure ~1080 dash  ││ 280px ││·
│ /64px    ││  ~760 settings)                ││ (poly,││·← thin
│ full-ht  ││ #FBFBFB panel, top-left 12px   ││ fixed)││·  ground
│ ground,  ││ radius, flat on #ECECEC ground ││ #FBFBFB││·  margin
│ search   │└────────────────────────────────┘└───────┘
│ in header│  ↑ 8px top ground strip (pt-2); pb-12 bottom strip → Ask warg
└──────────╵ · · · · · · · · · · · · · · · · · · · [✦ Ask warg]
Flat: the GROUND (#ECECEC, bg-shell-ground) is the base layer. The nav IS the ground color
(flat, a 1px #DCDCDC right border, no shadow). The content panel (#FBFBFB, bg-background) sits
on the ground with an 8px top strip, a 12px TOP-LEFT radius, a 1px #DCDCDC top border, and NO
shadow — flush-left to the nav hairline. The rail (#FBFBFB) is divided from content by a 1px
#E0E0E0 left border. A thin ground margin shows at the far-right (pr-2). Separation is hairlines
+ the #FBFBFB-on-#ECECEC fill difference — no drop shadows except true overlays.
NO global top bar — identity + search live in the nav header (Linear §5).
```
**RESOLVED — flat, hairline-separated panels, measured from native-resolution Linear captures**
(this supersedes the earlier "float on grey with a resting shadow" model). Measured tokens (light):
ground `#ECECEC`, panel `#FBFBFB`, hairline `#DCDCDC` (nav→content + header separators), rail seam
`#E0E0E0`, row hover `≈#F4F4F4` (the existing translucent wash on the lighter panel), active-nav fill
`#3C3C3D` (white text), nav width `235px`, row height `42px`, header `48px` / sub-bar `40px`, panel
radius `12px` (top-left), top inset `8px`, **panel shadow `none`**. Our accent stays `#5B5BD6` (status +
selected-row wash + focus/links — NOT Linear's `#5E6AD2`). Separation is hairlines + fill difference;
drop shadows are reserved for true overlays (menus, modals, command palette, the Ask card, the
collapsed/hover-nav overlay).
- **Nav:** full-height 235px expanded / 64px collapsed, flush to the viewport's left edge.
  It IS the ground color (`bg-shell-ground`, `#ECECEC`) — flat, not a floating panel — with a **1px
  `#DCDCDC` right border at all times** (the nav↔content hairline) and no shadow. A soft shadow appears
  only when it floats as an overlay in hover/collapsed mode (§6 exception). The nav **header** holds
  identity + search: `WorkspaceSwitcher` + a magnifier (⌘K). The active nav row is a `#3C3C3D` fill with
  white text (Linear's selected-nav; the Settings sub-nav matches). No global top bar, no persistent
  theme control (theme is ⌘K + Settings → Appearance).
- **Content:** the panel (`bg-background`, `#FBFBFB`) sits flat on the ground — `overflow-hidden` with a
  12px **top-left** radius (`rounded-tl-frame`) so content scrolls UNDER the rounded corner and behind the
  sticky header; a 1px `#DCDCDC` **top** border; **no shadow**; flush-left to the nav hairline (no gutter).
  An 8px ground strip shows above it (`pt-2`) and a thin ground margin at the far-right (`pr-2`); it stops
  short of the bottom (`pb-12`) so Ask warg's strip clears below it. Each page provides its own sticky
  `h-12` toolbar (a 1px `#DCDCDC` bottom hairline, `#FBFBFB` background) and an inner `overflow-auto`
  list-scroll; the panel's `overflow-hidden` clips both to the rounded corner. Scrollbars are overlay —
  invisible at rest, a thin thumb on hover/scroll, **no reserved gutter** (the right edge never jumps).
- **The warg agent (Linear's agent model — actor + conversational surface + settings home):** warg's
  agent is a first-class workspace **ACTOR**, not a corner chatbot. It has three seams, and the shell is
  built to RECEIVE it correctly (the agent itself ships in its own deliberate pass — do NOT improvise it):
  1. **Conversational surface — "Ask warg"** (`components/ask-warg.tsx`): a QUIET GHOST affordance docked
     to the **shell's bottom-right corner** — the strip the shortened canvas + rail (pb-12) leave below
     them (Linear's "Ask Linear") — an icon + "Ask warg" label with a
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
  selected. It is a `#FBFBFB` (`bg-background`) panel with the **same fill as the content**, butted flush
  to it and divided only by a 1px `#E0E0E0` left hairline (the content→rail seam) + the 1px `#DCDCDC` top
  hairline — **no gap, no radius, no shadow** (its mobile <1024px drawer keeps its overlay shadow).
  **RESOLVED — the rail appears ONLY on screens with real per-row detail (Approvals, Runs, Agents);
  Costs / Checkpoints / Reversals are full-width. Consistency means the rail is *identical when it
  appears*, not that it always appears.**
- **Ground reveals + bottom strip:** there is no all-around gutter — the content panel is flush-left to
  the nav hairline and the rail butts flush to content. The ground shows only as the 8px top strip
  (`pt-2`), the thin far-right margin (`pr-2`), and the `pb-12` bottom strip where Ask warg docks. The
  Settings sub-nav carries `border-r` (it sits in the ground tier, before the content panel).

### 1.3 Elevation (luminance first — DESIGN §6)
Elevation on the console is **luminance + hairlines, no resting shadow**: the `#FBFBFB` panel reads as
distinct from the `#ECECEC` ground purely through the fill difference + the 1px `#DCDCDC` / `#E0E0E0`
hairlines. **No panel drop shadow** (the earlier `0_1px_2px` resting shadow is removed). Stronger
elevation is reserved for things that float ABOVE the plane: raised `bg-card` (menus, modals) and true
overlays (modal, sheet, popover, the Ask card, the collapsed/hover-nav overlay) carry the soft overlay
shadow. Inside a panel: hairline + surface contrast, no shadow.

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

### Approvals  (the live demo of the thesis — do first)
- **Pattern:** decision surface = grouped Row list (left) + decide-with-context rail (right).
- **Story number:** the held queue ("27 actions waiting · oldest 18d").
- **List:** grouped by agent+action+rule (globals once in header: count, value range, the rule, one
  trust chip); instance rows stripped to varying amount + age. StatusGlyph = held/pending.
- **Rail:** idle → queue summary; row selected → the decide pane (why stopped / if approved / if wrong
  → fixable-or-not in plain language / agent trust / reasoning). Approve = primary, Deny = danger.
- **Co-located actions:** Approve/Deny live in the rail with the selected item. **RESOLVED — group-level
  "approve all matching" is deferred to a later deliberate pass, NOT the first recompose. Single
  decisions first.**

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
- **Step detail = inline expand (warg-specific; the Linear principle is detail-in-canvas, inline is our fit):**
  selecting a row EXPANDS its `StepDetail` in place, full column width, indented past the glyph column so the
  spine continues through it; one open at a time. The detail folds in what the old Evidence drawer trapped —
  **Inputs** + **Outcome** (JSON in mono code blocks at radius-surface) + **Causal link** (prev→this hash) +,
  on the broken step, the plain-English break reason in red. (Decision-trace / per-step undo stay in
  Activity's full Evidence panel; whole-run Reverse covers undo here.) `StepDetail` is shared from
  `app/console/runs` so the inline expand and replay render the identical body.
- **Replay = in place (warg-specific):** no drawer. A quiet floating control bar pinned bottom-center
  (radius-control, overlay shadow) — Prev / Play / Next + "step n / N" + exit. Play highlights the active step
  (selected wash) + auto-expands its `StepDetail`, scrolls it into view, advances on an interval; exiting
  collapses back to the plain timeline. Drives the SAME inline detail as selection.
- **Reverse = centered modal:** destructive confirm in a centered `Dialog` over the canvas (radius-surface,
  overlay shadow, dimmed backdrop) — symmetric, no stranded edge. Reuses the real reverse machinery
  (`ReverseRunBody`, presentation-agnostic so the legacy Sheet view still wraps the same body); dual-register
  kept (reverse-causal-order, "N steps will be reversed", per-step Compensable/Irreversible with the
  past-pivot point-of-no-return, inverse `→` lines in mono; Cancel neutral + Reverse N steps danger).
- **Graph = centered overlay:** the visual dependency graph (nodes + edges + SVG arcs) opens in a centered
  `Dialog` at canvas width — not a right drawer, not a text imitation in the body. (`CausalGraphView` default
  visual variant; the `variant="console"` row form is retained for potential reuse but no longer rendered
  inline.)

### Agents
- **Pattern:** Row list; if one agent, a **summary**, not a table (the old 1-row-table slop).
- Story: per-agent integrity (tampered count) + trust tier.
- Rail: selected agent → trust history, recent events, cost, tampered breakdown. `[CONFIRM]`.

### Checkpoints
- **Pattern:** banner-once + Row list (fixes the 12-identical-rows monotony).
- Global facts ("no external anchor configured", signing key) stated **once** at the top, NOT per row.
- Rows: show only the **varying** field (timestamp), StatusGlyph, the differentiating hash segment.
- The signing-key + "verify without trusting warg" explainer stays (best honesty content). `[CONFIRM]`.

### Reversibility / Reversals  (untangle — split the two jobs)
- **Pattern:** two clearly separated sections (or split pages): the **taxonomy** (reference: action
  classes + inverses — config/teaching) vs the **reversals log** (activity: what got reversed — Row list).
- Lead with the actual reversals (activity); taxonomy is reference, not the headline.
- Resolve nav-vs-title naming (Reversals nav / Reversibility page → pick one). `[CONFIRM the untangle]`.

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
