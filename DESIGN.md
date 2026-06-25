# Warg — DESIGN.md

A plain-text design system for the **warg console** (the product dashboard at
`/console`). Follows the [Stitch DESIGN.md format](https://stitch.withgoogle.com/docs/design-md/specification/)
(see VoltAgent/awesome-design-md). Drop-in for AI coding agents: build pages that
match this language. Tokens are wired into Tailwind via CSS variables in
`apps/web/app/globals.css` and `apps/web/tailwind.config.ts` (light + dark).

> Voice: plain, precise, technical. Banned words: *amazing, unleash, incredible,
> seamless, effortless, powerful, supercharge, magic*. Every empty state names the
> next action.

---

## 1. Visual Theme & Atmosphere

Warg is an accountability layer for AI agents: a dense, calm, trustworthy control
surface in the lineage of **Supabase Studio**, **Linear**, and **Stripe**. Grey
builds every structure; a single indigo accent marks what is active or actionable;
status colors appear only on status. The interface is **status-first** (is everything
verified and okay?), **data-dense** (power users want rows, not whitespace), and
**grounded** (no card floats in an empty canvas). It is monochrome by default like a
GitHub table — color is information, never decoration.

---

## 2. Color Palette & Roles

Color is wired as RGB channel triplets so Tailwind `<alpha-value>` opacity modifiers
work (`bg-accent/10`). Three families: **greyscale** (all structure), **accent**
(one only), **status** (status only).

### Surfaces & borders — LIGHT

| Token          | Hex       | Tailwind class | Role                                            |
| -------------- | --------- | -------------- | ----------------------------------------------- |
| bg-base        | `#FCFCFD` | `bg-background` | Page ground — everything sits on this           |
| bg-surface     | `#FFFFFF` | `bg-card`      | Raised content: cards, panels, table body       |
| bg-subtle      | `#F7F8F9` | `bg-surface`   | Chrome: toolbars, sidebar, footer, table header, hover |
| bg-inset       | `#F0F1F3` | `bg-inset`     | Inset wells: inputs, code blocks, nested fills  |
| border         | `#E8E9EC` | `border-border` | Default hairline divider                        |
| border-strong  | `#D7E0E3` | `border-border-strong` | Hover / emphasis border                  |

### Surfaces & borders — DARK

| Token          | Hex       | Tailwind class | Role                       |
| -------------- | --------- | -------------- | -------------------------- |
| bg-base        | `#0C0D0F` | `bg-background` | Page ground               |
| bg-surface     | `#141619` | `bg-card`      | Raised content            |
| bg-subtle      | `#1A1D21` | `bg-surface`   | Chrome / hover            |
| bg-inset       | `#22262B` | `bg-inset`     | Inset wells               |
| border         | `#23262B` | `border-border` | Default hairline          |
| border-strong  | `#2E3239` | `border-border-strong` | Hover / emphasis   |

### Text — four emphasis tiers (never flat grey)

| Token          | Light     | Dark      | Tailwind class   | Role                                          |
| -------------- | --------- | --------- | ---------------- | --------------------------------------------- |
| text-primary   | `#16181D` | `#F2F3F5` | `text-foreground` | Titles, key values, active rows               |
| text-secondary | `#494F59` | `#B6BCC6` | `text-secondary`  | Body values, table cell content               |
| text-muted     | `#8A909A` | `#7B828D` | `text-muted`      | Supporting text, descriptions, inactive nav   |
| text-faint     | `#B4B9C2` | `#545A63` | `text-faint`      | Row numbers, type tags, footnotes, hints      |

Use **all four** on every screen. Never pure `#000` text; never a pure-white dark
surface.

### Accent — indigo (active-nav / primary / focus / link ONLY)

| Token         | Value                   | Tailwind            |
| ------------- | ----------------------- | ------------------- |
| accent        | `#5B5BD6`               | `bg-accent` `text-accent` |
| accent-hover  | `#5151C9`               | `hover:bg-accent-hover` / `bg-primary-hover` |
| accent-press  | `#4646B8`               | `active:bg-accent-press` |
| accent-subtle | `rgba(91,91,214,0.10)`  | `bg-accent/10`      |

Indigo is the **only** accent. It appears on the active nav item, primary buttons,
focus rings, and links. Nowhere else.

### Status — status only, never decoration (each has a /10 background)

| Token             | Hex       | Tailwind     | Use                          |
| ----------------- | --------- | ------------ | ---------------------------- |
| verified          | `#2E9E5B` | `text-verified` `bg-verified/10` | Integrity verified ✓     |
| tampered / failed | `#DA3838` | `text-tampered` `text-failed` `bg-tampered/10` | Integrity tampered ✗ / failed |
| blocked           | `#C77A1B` | `text-blocked` `bg-blocked/10` | Policy blocked            |
| pending           | `#6B7280` | `text-pending` `bg-pending/10` | Awaiting approval         |

**Color rule:** grey builds all structure; indigo only on active/primary/focus/link;
status colors only on status; nothing else gets color.

### Action colors — decisions, not status

Buttons carry **intent**, not verdicts. Map them to one sanctioned spec; never invent
ad-hoc greens/reds per screen:

| Action | Treatment | Token |
| --- | --- | --- |
| **Primary / Approve / Confirm** | filled accent | `bg-accent text-white`, hover `bg-accent-hover`, focus `ring-accent/50` |
| **Destructive / Deny / Delete** | quiet outline that intensifies to red on hover | `border-border text-muted`, hover `border-tampered/40 bg-tampered/10 text-tampered` |
| **Secondary** | outline | `border-border text-foreground`, hover `bg-subtle` |

**Approve is the accent, Deny is the blocked/tampered red — no ad-hoc greens.** Green
(`verified`) is an **integrity verdict** ("the chain checks out"), shown as text/pills on a
*resolved* state — never as an action button. Painting Approve green conflates "this is
verified/good" (a status truth) with "I am approving" (an intent); the one-accent system
already carries primary intent in indigo, so the primary action is indigo everywhere.

---

## 3. Typography Rules

- **Sans:** Inter (`--font-sans`, loaded via `next/font`). **`tabular-nums` is ALWAYS
  ON** (set on `body`) so digits align and never jitter on live updates.
- **Mono:** Geist Mono / JetBrains Mono (`--font-mono`) for **machine values only**:
  ids, hashes, `agent_id`s, keys, costs, token counts, model strings, code, and raw
  timestamps inside log rows. Human-readable prose (date ranges, sentence labels,
  window summaries) is Inter — see "Mono is for machine values only" below.
- Inter is tuned: `font-feature-settings: "cv02","cv03","cv04","cv11"`, negative base
  tracking. Max **3 font sizes per component**.

### Scale (size / line-height / weight / tracking)

| Tier      | Spec                       | Use                                   |
| --------- | -------------------------- | ------------------------------------- |
| display   | 24 / 30 / 600 / -0.02em    | Big numbers, marketing-grade headers  |
| h1        | 19 / 26 / 600 / -0.015em   | Page title                            |
| h2        | 16 / 22 / 600 / -0.011em   | Section / card heading                |
| body      | 14 / 21 / 400              | Default reading text                  |
| body-med  | 14 / 21 / 500              | Emphasized body, labels-in-row        |
| section   | 13 / 18 / 400              | Section labels (sentence-case, quiet) |
| meta      | 12 / 16 / 400              | Timestamps, captions, hints           |
| mono-data | 13 / 20 / 450              | All technical/data values (mono)      |

Always use four emphasis tiers per screen — never a flat single grey.

### Section labels — quiet, never stamped

Section headers are sentence-case Inter, 13px, weight 400, `text-secondary`, no
letter-spacing, no background, no filled bar. They sit on the page ground above
their content. A label names the section; it does not announce it. NEVER all-caps
+ tracked + filled-grey-bar — that is the canonical AI-dashboard slop pattern and
is banned. Use the `SectionLabel` primitive; do not hand-roll header bars.

### Mono is for machine values only

JetBrains Mono renders ONLY machine values: hashes, IDs, keys, costs, token
counts, model strings, raw timestamps inside log rows. Human-readable prose — date
ranges, sentence labels, descriptions, window summaries like "Jun 8, 01:09–01:22" —
is ALWAYS Inter. If a human reads it as a sentence, it is not mono. **Window summaries
("Last 7 days") and chart axis time labels are Inter, not mono** — only the value axis
(costs/tokens) stays mono.

---

## 4. Component Stylings

All interactive elements get a **`:focus-visible`** accent ring (keyboard focus only,
distinct from mouse). Hover is a background tint. Press is `scale(0.98)` only — never
bounce. Drive open/checked/active states off Radix **`data-state`**.

**Button**
- primary: `bg-accent text-white`, hover `bg-accent-hover`, press `scale(0.98)`
- secondary/outline: `border border-border text-foreground`, hover `bg-subtle`
- ghost: `text-muted`, hover `bg-subtle text-foreground`
- focus-visible: `ring-2 ring-accent/50`; disabled: `opacity-50`; loading: skeleton/disabled label (never a spinner as primary affordance)

**Card**: `bg-card border border-border rounded-[10px] p-6`. Elevation comes from the
base/card contrast + 1px border — **no box-shadow**. Interactive card hover: `bg-base`
tint + `border-border-strong`.

**Decision surface** (human-in-the-loop: approvals, reversals, anything where a person
commits an agent action): a list of held items + a **decide-with-context** detail (split
pane ≥1024px, drawer below). The detail must show what the reviewer decides *with*, never
just the trigger: the **matched rule**, the **blast radius** (the tool + concrete inputs as
a readable key/value summary — raw `JSON.stringify` collapses behind a `view raw` disclosure,
never leads), the **inverse / irreversibility** (name the inverse if reversible/compensable;
say "irreversible" prominently if not — that raises the stakes), and the **actor's trust**
(tier + recent integrity). Right-size: 0 = calm empty state; 1 = the single detail, no queue
chrome; many = the full triage. Group identical held actions (same actor + action + inputs)
into one row with a count and let one decision apply to the group.
**Dual register at the decision moment:** plain-language Inter leads, mono supports. Each line
states a self-contained consequence ("$110.00 is above your $45.00 approval limit." / "If this
is wrong, it's fixable." / "This can't be undone.") with the machine value as quiet mono support
beneath (`amount_usd >= 45 · observed 110`). **Never surface reversibility taxonomy** at the
decision (no "Compensable / Pivot / Idempotent") and never link out to another tab to understand
the consequence — the surface is self-contained.

### List & row grammar

**This is THE way lists and tables are composed in the console.** A row is one flex container
with two zones, never a column grid. Use the shared `ListView / ListRow / ListProps / Prop`
primitive (`components/console/list`), which bakes in the rhythm, wash, and reflow.

- **Identity (left)** — `flex-1 min-w-0`, the human-meaningful name; truncates when space is
  tight. Dual register: a machine id (mono) can lead with a plain goal/summary (Inter) beside it.
- **Properties (right)** — `flex-shrink-0 flex-wrap` chips with a constant `gap-x-3 gap-y-1.5`.
  They hold firm and never squeeze; each chip is self-labelling ("6 steps", "$0.12", "step 6"),
  so **no column header strip is needed**. Mono only for the machine value.
- **The wash IS the affordance.** Whole row is the click target (`cursor-pointer`). Hover =
  `bg-foreground/[0.04]` (~4%). Selected (list-beside-pane pages) = `bg-accent/[0.06]` (~6%) +
  a 2px accent left edge. No chevron, no per-row "enter" button, no dead index column.
- **One density rhythm, everywhere:** `min-h-11` (44px), `py-3`, `px-4`, `text-[13px]`, identity↔
  properties `gap-3`. The only separator is one bottom hairline (`divide-y divide-border` on the
  container) — never `border-r` per cell.
- **The row reflows itself.** Horizontal on `lg+`; stacks vertical below (identity on top,
  properties wrap beneath). Identity is never hidden; low-priority chips drop via `Prop`'s
  `priority` (`always` / `md` / `lg`). Fixed-narrow rails pass `stack` to stay vertical at all
  widths. Wash transitions are a fast `ease-out` color change (fine under `prefers-reduced-motion`,
  which only forbids transforms/entrance animation).
- **Grouping — say global facts once.** When many rows share the same global facts (same agent,
  rule, type), group them: state the globals **once** in a group header (lead = identity, e.g.
  "issue_refund · clothing-support"; support = count, value range, the rule; one trust chip), and
  strip the instance rows beneath to **only what varies** (e.g. the trigger figure + age). Never
  stamp a global fact on every row. Groups collapse with a header caret (occasional action: fast
  ease-out height, reduced-motion safe); a single-instance group renders its instance inline on
  the header rather than as a heavy collapsible (right-size to data). The Approvals queue is the
  reference: 27 near-identical cards became one group header + a scannable column of amounts.

**Input**: `h-9 bg-inset border border-border rounded-[8px]`; focus-visible
`border-accent ring-2 ring-accent/30`; error `border-tampered`; disabled `opacity-60`.

**Badge / chip**: pill (`rounded-full`) **only** on chips. Status badge = single
leading dot + semantic text on `/10` background. Integrity badge high-contrast
(verified green / tampered red).

**Navigation**: two-tier sidebar (56px icon rail + 240px labeled panel). Active item =
`text-accent` + `bg-accent/10`; inactive = `text-muted`, hover `bg-subtle`.

**Lists & tables** are composed in the **List & row grammar** below — flowing
identity + property rows, not a rigid column grid. Do not build new boxed-cell
tables (`grid-cols-[…]` + `border-r` per cell + an index column); see the grammar.

**Modal / Sheet / Drawer**: Radix Dialog/Sheet; overlay = dim only (no blur). Drawer
enters 260ms `cubic-bezier(0.32,0.72,0,1)`. A single soft shadow is allowed here only
(it floats above the app by design); everywhere else, no shadow.

---

## 5. Layout Principles

- **Spacing scale (strict 4px):** `4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64`. No
  arbitrary values.
- **Card padding:** 24. **Section gap:** 24. **Setting row:** 16 / 16. **Table cell:**
  10 / 12. **Page padding:** 32.
- **Sidebar:** 56px rail + 240px panel. Content max-measure ~1080px for dashboards,
  ~760px for settings forms.
- Density over whitespace. Ground every screen with a toolbar + bordered containers;
  never let content float in an empty canvas.

---

## 6. Depth & Elevation

There is **no shadow-based elevation**. Hierarchy is built from:
1. **Surface contrast** — `bg-surface (#FFFFFF)` cards on `bg-base (#FCFCFD)`.
2. **1px borders** — `border` for dividers, `border-strong` for emphasis/hover.
3. **Spacing** — the 4px scale separates groups.

The single exception: overlay layers (modal, sheet, drawer, popover) may use one soft
neutral shadow because they genuinely float above the application.

---

## 7. Do's and Don'ts

**Do**
- Build structure in grey; reserve indigo for active/primary/focus/link.
- Use status color only on status; keep integrity badges high-contrast.
- Use skeleton screens (content-shaped grey placeholders), never spinners.
- Use optimistic UI for toggles/approve-deny/theme; reconcile after.
- Show keyboard hints in `text-faint` next to actions that have shortcuts.
- ✅ Use quiet sentence-case `SectionLabel` text sitting on the page ground.
- ✅ Reserve mono for hashes, IDs, costs, tokens, keys, model strings.
- ✅ Show absence as quiet text on the page ground (label + a muted line).
- ✅ Group rows that share globals; state the global once in a header, vary only the rows.

**Don't (FORBIDDEN anti-patterns)**
- ❌ Section labels in ALL-CAPS, letter-spaced, on a filled grey bar.
- ❌ Human-readable dates or prose rendered in JetBrains Mono.
- ❌ Show a time-range option the backend can't filter — fake ranges are slop.
- ❌ Rigid `grid-cols-[…]` box-per-cell tables, `border-r` cell dividers, or dead index columns.
- ❌ Chevrons or "enter" buttons to open a row (the whole-row wash is the affordance).
- ❌ Per-page list spacing guesses — use the one row density rhythm (`min-h-11`, `py-3`, `px-4`).
- ❌ Reversibility taxonomy ("Compensable / Pivot / Idempotent") at a decision moment.
- ❌ Standalone green action buttons (Approve = indigo accent; status green is status only).
- ❌ Bordered-box or centered-float empty states (use quiet text on the page ground).
- ❌ Stamping a global fact on every row when the rows could be grouped under one header.
- ❌ Gradients · glassmorphism / backdrop-blur · glow / colored shadows
- ❌ Box-shadow used for elevation (use borders + surface contrast)
- ❌ Scale-on-hover or bounce (press `scale(0.98)` only)
- ❌ More than one accent · decorative color
- ❌ Content floating in an empty canvas
- ❌ `rounded-full` on blocks (max radius 10px; pills only on chips)
- ❌ Hero illustrations / 3D / emoji / ✨🚀
- ❌ Pure `#000` text or pure-white dark surfaces
- ❌ More than 3 font sizes in one component

---

## 8. Motion & Responsive Behavior

**Motion** (tight tokens):
- hover **150ms** · press **120ms** `scale(0.98)` · state **200ms** · drawer **260ms**
  `cubic-bezier(0.32,0.72,0,1)` · page **0ms**.
- Skeletons, never spinners. `prefers-reduced-motion` drops all transforms and the
  skeleton pulse.

**Responsive**:
- KPI strip: 5-up on `lg`, 3-up on `sm`, 2-up on mobile.
- Sidebar collapses to the icon rail on narrow widths; panel is toggle-able.
- Touch targets ≥ 36px. Tables scroll horizontally rather than reflow; key columns
  stay pinned where possible.

### Time ranges & bucketing

Any time-series view (Costs, Activity, Rule activity, Overview charts) uses a segmented
range control (**24h / 7d / 30d**) in the toolbar right-cluster, paired with refresh so
the right side reads as one cluster: `[ 24h · 7d · 30d ] [⟲]`. The track is one
hairline-bordered container; segments divide with `gap-px`; selected = `bg-card` +
`text-foreground`, unselected = `text-muted` hover `text-foreground`; mono 11.5px. Press
feedback is `transition-transform 120ms` + `active:scale-[0.98]` only (occasional action,
minimal motion), gated by `motion-safe`.

Range and bucket granularity are **COUPLED and derived**, never independent:
**24h → hourly, 7d → 6-hour, 30d → daily**. The series is **zero-filled** across the full
window so axes stay stable with sparse data (no gaps, no NaN). The window summary is human
prose in Inter ("Last 7 days"), never a mono timestamp range. A range control must always
drive **real server-side filtering** (`/api/costs?range=…` → `EventQuery.from/.to`) — never
render a range option the data/endpoint can't actually serve. No decorative ranges; ship
only the ranges there's data to populate (architecture stays range-generic for later).

**Default to the range most likely to contain data, not the narrowest.** Opening on an empty
24h makes a live product look dead; open on the widest shipped range (30d) so the page leads
with its story, and let the user narrow from there.

### Empty states

Absence is quiet text on the page ground: the section's sentence-case label + a single muted
line beneath it ("By agent" / "No attributable cost in this range."). **Never a bordered box,
rounded card, or centered-float container for emptiness** — chrome is earned by content. A
zero-filled chart shows its flat baseline plus one muted line; a breakdown with no rows shows
just the label + the muted line. This matches how the whole console signals absence.

---

## 9. Agent Prompt Guide

**Quick reference — wire-accurate Tailwind classes**

```
Ground:    bg-background        (bg-base    #FCFCFD / #0C0D0F)
Card:      bg-card              (bg-surface #FFFFFF / #141619)
Chrome:    bg-surface           (bg-subtle  #F7F8F9 / #1A1D21)
Inset:     bg-inset             (#F0F1F3 / #22262B)
Hairline:  border-border        (#E8E9EC / #23262B)
Emphasis:  border-border-strong (#D7E0E3 / #2E3239)
Text:      text-foreground / text-secondary / text-muted / text-faint
Accent:    bg-accent text-accent  hover:bg-accent-hover  active:bg-accent-press  bg-accent/10
Status:    text-verified|tampered|blocked|pending|failed  (+ /10 bg)
Mono data: font-mono (tabular-nums is global)
```

**Ready-to-use prompt:** "Build a `<screen>` for the warg console. Ground it on
`bg-background` with a 40px `bg-surface` toolbar. Put data in `bg-card` containers with
`border-border`. Use the four text tiers (foreground/secondary/muted/faint), `font-mono`
for every id/hash/amount/timestamp, and `tabular-nums`. Indigo (`accent`) only on the
active item, primary button, focus ring, and links; status colors only on status. No
shadows, gradients, blur, or scale-on-hover; press is `scale(0.98)`. Loading = skeleton
rows, not spinners. Empty state names the next action."
