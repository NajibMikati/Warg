# Warg — DESIGN.md

A plain-text design system for the **warg console** (the product dashboard at
`/console`). Follows the Stitch DESIGN.md format. Drop-in for AI coding agents: build
pages that match this language. Tokens are wired into Tailwind via CSS variables in
`apps/web/app/globals.css` and `apps/web/tailwind.config.ts` (light + dark).

Pair this file with **PRIMITIVES.md** (the 8 primitives + composition grammar) and
**LINEAR-FORENSICS.md** (pixel reference). The core method: **don't design screens,
design ~8 primitives; screens are thin compositions of them.**

> Voice: plain, precise, technical. Banned words: *amazing, unleash, incredible,
> seamless, effortless, powerful, supercharge, magic*. Every empty state names the
> next action.

---

## 0. The one rule everything else serves

**Build primitives, not screens.** A page is a composition of a small set of primitives
(StatusGlyph, Menu, Pill, Button, Toggle, Select, Segmented, Row). Styling lives in the
primitive, never hand-rolled per screen. This is why the console stays consistent: there
is essentially one row, one menu, one chip, one highlight — learn one screen, you know
them all. If you find yourself styling a box on a screen, stop: it belongs in a primitive
or it shouldn't exist. See PRIMITIVES.md.

**The spec describes the code, not the original plan.** When a primitive ships, its entry in
this doc is updated to match the shipped component before anything composes on it. If this doc
and a signed-off component disagree, the component is right — fix the doc, never the reverse.

---

## 1. Visual Theme & Atmosphere

Warg is an accountability layer for AI agents: a dense, calm, trustworthy control surface
in the lineage of **Linear**, **Supabase Studio**, and **Stripe**. Grey builds every
structure; a single indigo accent marks what is active or actionable; status colors appear
only on status. The interface is **status-first** (is everything verified and okay?),
**data-dense** (rows, not whitespace), and **calm** — content sits on the page ground, not
in floating boxes. Monochrome by default like a GitHub table — color is information, never
decoration.

---

## 2. Color Palette & Roles

Color is wired as RGB channel triplets so Tailwind `<alpha-value>` opacity modifiers work
(`bg-accent/10`). Three families: **greyscale** (all structure), **accent** (one only),
**status** (status only).

### Surfaces & borders — LIGHT
| Token | Hex | Tailwind | Role |
|---|---|---|---|
| bg-base | `#FCFCFD` | `bg-background` | Page ground — everything sits on this |
| bg-surface | `#FFFFFF` | `bg-card` | Raised content: side panels, floating menus |
| bg-subtle | `#F7F8F9` | `bg-surface` | Chrome: toolbar, sidebar, hover wash base |
| bg-inset | `#F0F1F3` | `bg-inset` | Inset wells: inputs, code blocks |
| shell-ground | `#EBEDF0` | `bg-shell-ground` | App shell chrome — nav, top bar, side panels, and the ground the docked content pane tucks into (one continuous surface) |
| border | `#E8E9EC` | `border-border` | Default hairline (genuine containers only) |
| border-strong | `#D7E0E3` | `border-border-strong` | Hover / emphasis border |

### Surfaces & borders — DARK
| Token | Hex | Tailwind | Role |
|---|---|---|---|
| bg-base | `#0C0D0F` | `bg-background` | Page ground |
| bg-surface | `#141619` | `bg-card` | Raised content (panels, menus) |
| bg-subtle | `#1A1D21` | `bg-surface` | Chrome / hover |
| bg-inset | `#22262B` | `bg-inset` | Inset wells |
| shell-ground | `#1B1E23` | `bg-shell-ground` | App shell chrome — nav, top bar, side panels, and the ground the docked content pane tucks into (one continuous surface) |
| border | `#23262B` | `border-border` | Default hairline |
| border-strong | `#2E3239` | `border-border-strong` | Hover / emphasis |

Elevation = surface luminance, not shadow. Light: base `#FCFCFD` → raised `#FFFFFF`.
Dark: base `#0C0D0F` → raised `#141619`. Up = brighter, both themes.

### Text — four emphasis tiers (never flat grey)
| Token | Light | Dark | Tailwind | Role |
|---|---|---|---|---|
| text-primary | `#16181D` | `#F2F3F5` | `text-foreground` | Titles, key values, active rows |
| text-secondary | `#494F59` | `#B6BCC6` | `text-secondary` | Body values, cell content |
| text-muted | `#8A909A` | `#7B828D` | `text-muted` | Support text, descriptions, inactive nav |
| text-faint | `#B4B9C2` | `#545A63` | `text-faint` | Type tags, footnotes, hints |

Use **all four** on every screen. Never pure `#000`; never a pure-white dark surface.

### Accent — indigo (active-nav / primary / focus / link ONLY)
| Token | Value | Tailwind |
|---|---|---|
| accent | `#5B5BD6` | `bg-accent` `text-accent` |
| accent-hover | `#5151C9` | `hover:bg-accent-hover` |
| accent-press | `#4646B8` | `active:bg-accent-press` |
| accent-subtle | `rgba(91,91,214,0.10)` | `bg-accent/10` |

Indigo is the **only** accent: active nav, primary buttons, focus rings, links, the
selected-row wash. A lighter tint is allowed only for small status glyphs (read at 16px).

### Status — status only, never decoration (each has a /10 background)
| Token | Hex | Tailwind | Use |
|---|---|---|---|
| verified | `#2E9E5B` | `text-verified` `bg-verified/10` | Integrity verified |
| tampered / failed | `#DA3838` | `text-tampered` `bg-tampered/10` | Tampered / failed |
| blocked | `#C77A1B` | `text-blocked` `bg-blocked/10` | Policy blocked |
| pending | `#6B7280` | `text-pending` `bg-pending/10` | Awaiting approval |

**Color rule:** grey builds structure; indigo only on active/primary/focus/link; status
colors only on status; nothing else gets color.

### Action colors — decisions, not status
| Action | Treatment |
|---|---|
| **Primary / Approve / Confirm** (variant `primary`) | filled accent: `bg-accent text-white`, hover `bg-accent-hover`, focus `ring-accent/50` |
| **Destructive / Deny / Delete** (variant `danger`) | quiet outline → red on hover: `border-border text-muted`, hover `border-tampered/40 bg-tampered/10 text-tampered` |
| **True destructive confirm only — rare** (variant `dangerSolid`) | filled red: `bg-tampered text-white`, hover `bg-tampered/90`. Never used beside Approve. |
| **Secondary** (variant `neutral`) | outline: `border-border text-foreground`, hover `bg-subtle` |

**Approve is the accent, Deny is the red — no ad-hoc greens.** Green (`verified`) is an
integrity verdict shown as text/pills on a resolved state, never an action button.

---

## 3. Typography Rules

- **Sans:** Inter (`--font-sans`). `tabular-nums` is ALWAYS ON (set on `body`) so digits
  align and never jitter on live updates.
- **Mono:** Geist Mono (`--font-mono`) for **literal code only**: rule expressions
  (`amount_usd >= 45`), raw JSON, keys/field names, hashes, filenames/commands,
  tool/function tokens (`issue_refund`), versioned identifiers (model strings).
  **Everything a human reads — amounts, dates, ages, counts, agent ids/names, prose — is
  Inter.** Mono is the exception, not the default for data.
- Inter tuned: `font-feature-settings: "cv02","cv03","cv04","cv11"`, negative base
  tracking. Max **3 font sizes per component**.

### Scale (size / line-height / weight / tracking)
| Tier | Spec | Use |
|---|---|---|
| display | 24 / 30 / 600 / -0.02em | Big numbers |
| h1 | 19 / 26 / 600 / -0.015em | Page title |
| h2 | 16 / 22 / 600 / -0.011em | Section / card heading |
| body | 14 / 21 / 400 | Default reading text |
| body-med | 14 / 21 / 500 | Emphasized body, labels-in-row |
| section | 13 / 18 / 400 | Section labels (sentence-case, quiet) |
| meta | 12 / 16 / 400 | Timestamps, captions, hints |
| mono-code | 11.5–13 / 450 | Literal code/keys (mono) |

### Section labels — quiet, never stamped
Sentence-case Inter, 13px, weight 400, `text-secondary`, no letter-spacing, no background,
no filled bar. Sits on the page ground above its content. NEVER all-caps + tracked +
filled-grey-bar — the canonical AI-dashboard slop pattern, banned. Use the `SectionLabel`
primitive; do not hand-roll header bars.

### Mono is for code only
Geist Mono renders ONLY things literally code: expressions, JSON, keys, hashes, filenames,
commands, tool/function tokens, model strings. **Dollar amounts, counts, IDs, agent names,
dates, ages, axis labels are Inter** with `tabular-nums`. Test: *would this token appear in
a code block or be copy-pasted into a config?* If no, it is Inter.

### Content sits on the page — hierarchy from type, not boxes
The console reads like Linear's activity feed: rows, sections, and empty states sit
directly on the page ground with **no border, no card, no divider lines**. Hierarchy comes
from **size and text color** (prominent title, foreground values, muted support, faint
timestamps) and from **spacing** (tight within a section, real gap between sections) —
never from chrome. A whole-row hover/selected **wash** is the only affordance a list row
gets. **Borders are reserved for genuine containers only:** a floating tooltip/menu, a side
panel, an interactive control (segmented toggle, input), and a literal code chip / diff
block. If a box is empty or merely groups text, delete the box.

---

## 4. Component Stylings

All interactive elements get a `:focus-visible` accent ring. Hover is a background tint.
Press is `scale(0.98)` only — never bounce. Drive open/checked/active off Radix `data-state`.

**StatusGlyph** (`components/console/status-glyph.tsx` — warg's signature, pre-attentive
integrity state; see PRIMITIVES.md). One parameterized SVG with **one shape (a circle) for
all entities** — **state is the only visual channel**. (Events, runs, and checkpoints each
live on their own page, so shape carries no information within a list and just adds fuss at
14px.) `entity` stays an **optional, non-shaping** API prop for a possible future mixed view.
State drives color + mark from the status palette on the active mark over a neutral track:
verified ✓ (green) / tampered ✕ (red) / blocked ! (amber) / held half-fill (amber) /
pending dashed (grey) / **reversed undo mark (neutral grey `text-muted`, never indigo)** /
neutral empty ring. 16px default, 14px dense. Never ship N separate status icons. This makes
integrity readable across a dense list without reading words.

**Button** (`components/ui/button.tsx`) — flat, hairline, no shadow; hover = tint;
press `scale(0.98)`; focus-visible `ring-2 ring-accent/50`; disabled `opacity-50`;
`loading` = a calm pulse (never a spinner). Sizes `sm` (h-7) · `md` (h-8, default) ·
`lg` (h-9) · `icon`. Variants:
- **primary** — `bg-accent text-white`, hover `bg-accent-hover`. Approve / Confirm / the one primary action.
- **neutral** — `border border-border text-foreground`, hover `border-border-strong bg-foreground/[0.04]`. The **secondary** action role.
- **ghost** — `text-muted`, hover `bg-foreground/[0.04] text-foreground`. Tertiary / icon buttons.
- **danger** — quiet outline → red on hover: `border-border text-muted`, hover `border-tampered/40 bg-tampered/10 text-tampered`. **The default Deny/Delete** — stays quiet until hover so it never fights a filled `primary` Approve at a decision moment.
- **dangerSolid** — `bg-tampered text-white`. ONLY for a rare true destructive *confirm* (quarantined), never beside a primary Approve.
- **link** — inline `text-accent`, hover underline.

Approve = `primary` (NOT green); green is an integrity verdict, never an action.
**Deny = `danger`** (quiet outline → red), never a filled red beside Approve.

**Panel / genuine container**: borders + `bg-card` are for things that genuinely float or
contain — side panels, floating menus, code/diff chips, interactive controls. `border
border-border rounded-[10px]`, **no box-shadow** (shadow only on true overlays, §6). A data
block, section, or empty state is NOT a container — it sits on the page ground (§3). Do not
wrap data in a card just to group it.

**Decision surface** (approvals, reversals — human commits an agent action): a list of held
items + a **decide-with-context** detail (split pane ≥1024px, drawer below). The detail
shows what the reviewer decides *with*, never just the trigger: the **matched rule**, the
**blast radius** (tool + concrete inputs as a readable key/value summary; raw JSON collapses
behind `view raw`, never leads), the **inverse / irreversibility** (name the inverse if
fixable; say "this can't be undone" prominently if not), and the **actor's trust** (tier +
recent integrity). Right-size: 0 = calm empty state; 1 = the single detail, no queue chrome;
many = full triage. Group identical held actions (same actor + action + inputs) into one row
with a count; one decision can apply to the group.
**Dual register at the decision moment:** plain-language Inter leads, mono supports. Each
line states a self-contained consequence ("$110.00 is above your $45.00 approval limit." /
"If this is wrong, it's fixable." / "This can't be undone.") with the machine value as quiet
mono support beneath (`amount_usd >= 45 · observed 110`). **Never surface reversibility
taxonomy** (no "Compensable / Pivot / Idempotent") and never link out to another tab to
understand the consequence — the surface is self-contained.

### List & row grammar
**THE way lists/tables are composed.** A row is one flex container, two zones, never a
column grid. Use the shared `ListView / ListRow / ListProps / Prop` primitive
(`components/console/list`), which bakes in rhythm, wash, and reflow.
- **Identity (left)** — `flex-1 min-w-0`, human-meaningful name, truncates. A code token
  (mono tool name) may lead with a plain Inter summary beside it. The name is Inter.
- **Properties (right)** — `flex-shrink-0 flex-wrap` chips, constant `gap-x-3 gap-y-1.5`,
  hold firm, never squeeze. Each chip self-labelling ("6 steps", "$0.12", "step 6") — **no
  column-header strip needed**. Values are Inter; mono only for literal code/keys.
- **The wash IS the affordance.** Whole row is the click target. Hover `bg-foreground/[0.04]`.
  Selected (persistent, list-beside-pane) `bg-accent/[0.08]`, `rounded-md`, **no left edge**,
  no border, no chevron, no "enter" button, no dead index column. (One inset wash, sourced
  from `components/console/wash.ts` — same token as Menu rows + Segmented.)
- **One density rhythm** with two stops: default `~42px` (`py-2`); `dense` `~34px` (`py-1.5`)
  for grouped instance rows (Approvals). `text-[13px]`, `rounded-md` on the wash. **No
  divider lines, no card around the list** — rows sit on the page, separated by rhythm + wash
  (Linear: "separated by rhythm, not rules"); sections by a real gap. Never `border-r` per cell.
- **Reflow:** horizontal on `lg+`, stacks below (identity top, properties wrap). Identity
  never hidden; low-priority chips drop via `Prop` `priority` (`always`/`md`/`lg`).
- **Grouping — say global facts once.** When rows share globals (same agent, rule, type),
  state the globals **once** in a quiet group header (lead = identity e.g.
  "issue_refund · clothing-support"; support = count, value range, the rule; one trust chip),
  and strip instance rows to **only what varies** (trigger figure + age). Header is a quiet
  row + count + triangle disclosure via the `ListGroupHeader` primitive — **no box around the
  group**; pass `onToggle` to collapse, omit it for a static header. A single-instance group
  renders inline on the header; a lone group defaults expanded. The Approvals queue is the
  reference: 27 near-identical cards → one group header + a scannable column of amounts.

**Input**: `h-9 bg-inset border border-border rounded-[8px]`; focus-visible `border-accent
ring-2 ring-accent/30`; error `border-tampered`; disabled `opacity-60`.

**Badge / chip**: `rounded-full` **only** on chips. Status badge = single leading dot +
semantic text (color in the dot; redundant with text). Integrity badge high-contrast.

**Menu** (one primitive powers all selectors, command palette, context menu, switcher —
see PRIMITIVES.md): raised surface, ~8px radius, hairline; optional search-first header
input; ~40px rows; inset wash on hover/selected; hairline-separated groups; destructive last
and alone; submenu opens right, recursively a Menu.

**Navigation**: two-tier sidebar (56px icon rail + 240px panel). Active = `text-accent` +
`bg-accent/10`; inactive `text-muted`, hover `bg-subtle`.

**Modal / Sheet / Drawer**: Radix Dialog/Sheet; overlay = dim only (no blur). Drawer enters
260ms `cubic-bezier(0.32,0.72,0,1)`. One soft shadow allowed here only.

---

## 5. Layout Principles
- **Spacing scale (strict 4px):** `4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64`. No
  arbitrary values.
- **Section gap:** 24. **Setting row:** 16/16. **Page padding:** 32.
- **Three-zone shell:** fixed nav (sunken) │ fluid content (canvas) │ fixed context rail.
  The rail is polymorphic (decision properties / run properties / queue summary when nothing
  selected); its width never changes. Settings swaps to a centered ~760px reading column.
  Dashboards ~1080px measure.
- Density over whitespace. Ground a screen with a toolbar — **not** with bordered boxes
  around every block. Content sits on the page ground (§3); borders are for genuine
  containers only.

---

## 6. Depth & Elevation
No shadow-based elevation. Hierarchy from: (1) surface luminance (raised `bg-surface` on
`bg-base`, used for panels/menus), (2) 1px borders on genuine containers only, (3) the 4px
spacing scale. Single exception: true overlays (modal, sheet, drawer, popover) may use one
soft neutral shadow because they genuinely float.

---

## 7. Do's and Don'ts

**Do**
- Build structure in grey; reserve indigo for active/primary/focus/link.
- Build primitives, not screens; a page is a composition of PRIMITIVES.md primitives.
- Encode integrity state with `StatusGlyph` (one shape — a circle; **state is the only visual channel**, color + mark) so it's pre-attentive.
- Use status color only on status; keep integrity badges high-contrast.
- Use skeleton screens, never spinners. Optimistic UI for toggles/approve-deny/theme.
- Show keyboard hints in `text-faint` next to actions with shortcuts.
- Use quiet sentence-case `SectionLabel` on the page ground.
- Reserve mono for literal code; render amounts/dates/ages/counts/IDs/names as Inter + `tabular-nums`.
- Let rows/sections/empty states sit on the page; hierarchy from size + color + spacing.
- Show absence as quiet text on the page ground (label + a muted line).
- Group rows that share globals; state the global once in a header, vary only the rows.

**Don't (FORBIDDEN)**
- ❌ Borders/cards/divider lines around rows, sections, or empty states (boxes that merely group text).
- ❌ Ground a screen by wrapping every data block in a bordered container — content sits on the page; borders are for genuine containers only (menus, panels, code chips, controls).
- ❌ Section labels in ALL-CAPS, letter-spaced, on a filled grey bar.
- ❌ Mono on amounts, IDs, dates, counts, or any value a human reads as text.
- ❌ Show a time-range option the backend can't filter — fake ranges are slop.
- ❌ Rigid `grid-cols-[…]` box-per-cell tables, `border-r` cell dividers, dead index columns.
- ❌ Chevrons or "enter" buttons to open a row (the whole-row wash is the affordance).
- ❌ Per-page list spacing guesses — use the one row density rhythm.
- ❌ Reversibility taxonomy ("Compensable / Pivot / Idempotent") at a decision moment.
- ❌ Standalone green action buttons (Approve = indigo; status green is status only).
- ❌ Bordered-box or centered-float empty states (quiet text on the page ground).
- ❌ Stamping a global fact on every row when rows could be grouped under one header.
- ❌ Gradients · glassmorphism / backdrop-blur · glow / colored shadows.
- ❌ Box-shadow for elevation (use luminance + borders).
- ❌ Scale-on-hover or bounce (press `scale(0.98)` only).
- ❌ More than one accent · decorative color.
- ❌ `rounded-full` on blocks (max radius 10px; pills only on chips).
- ❌ Hero illustrations / 3D / emoji.
- ❌ Pure `#000` text or pure-white dark surfaces.
- ❌ More than 3 font sizes in one component.

---

## 8. Motion & Responsive Behavior
**Motion:** hover 150ms · press 120ms `scale(0.98)` · state 200ms · drawer 260ms
`cubic-bezier(0.32,0.72,0,1)` · page 0ms. Skeletons, never spinners.
`prefers-reduced-motion` drops all transforms and the skeleton pulse.

**Responsive:** KPI strip 5-up `lg` / 3-up `sm` / 2-up mobile. Sidebar collapses to icon
rail on narrow. Touch targets ≥ 36px. Rows reflow per the row grammar (§4).

### Time ranges & bucketing
Any time-series view uses a segmented range control (**24h / 7d / 30d**) in the toolbar
right-cluster, paired with refresh: `[ 24h · 7d · 30d ] [⟲]`. One hairline track; segments
`gap-px`; selected = `bg-card` + `text-foreground`; unselected `text-muted` hover
`text-foreground`. Press `transition-transform 120ms` + `active:scale-[0.98]`, `motion-safe`.
Range and bucket are **COUPLED**: 24h → hourly, 7d → 6-hour, 30d → daily. Series **zero-filled**
across the window (no gaps/NaN). Window summary is Inter prose ("Last 7 days"), never a mono
range. A range control must drive **real server-side filtering** — never a range the endpoint
can't serve. **Default to the widest shipped range (30d)** so the page leads with its story.

### Empty states
Absence = quiet text on the page ground: the section's sentence-case label + one muted line
("By agent" / "No attributable cost in this range."). **Never a bordered box, card, or
centered-float container for emptiness.** A zero-filled chart shows its flat baseline + one
muted line.

---

## 9. Agent Prompt Guide

**Wire-accurate Tailwind**
```
Ground:    bg-background        (#FCFCFD / #0C0D0F)
Raised:    bg-card              (#FFFFFF / #141619)  — panels & menus only
Chrome:    bg-surface           (#F7F8F9 / #1A1D21)  — toolbar, hover base
Inset:     bg-inset             (#F0F1F3 / #22262B)
Hairline:  border-border        (#E8E9EC / #23262B)  — genuine containers only
Emphasis:  border-border-strong (#D7E0E3 / #2E3239)
Text:      text-foreground / text-secondary / text-muted / text-faint
Accent:    bg-accent text-accent  hover:bg-accent-hover  active:bg-accent-press  bg-accent/10
Status:    text-verified|tampered|blocked|pending|failed  (+ /10 bg)
Mono:      font-mono — LITERAL CODE ONLY (expressions/keys/hashes/JSON/filenames/model strings)
Data:      Inter + tabular-nums — amounts, dates, ages, counts, IDs, names (NOT mono)
```

**Ready-to-use prompt:** "Build a `<screen>` for the warg console as a composition of the
primitives in PRIMITIVES.md. Ground it on `bg-background` with a `bg-surface` toolbar.
Content sits on the page ground — rows, sections, empty states have NO border or card;
hierarchy from the four text tiers + spacing + the row wash. Borders only for genuine
containers (menus, side panel, code chips, controls). Use `StatusGlyph` for integrity state.
Mono for literal code only; amounts/dates/IDs/names are Inter + `tabular-nums`. Indigo only
on active/primary/focus/link; status colors only on status. No shadows (except true
overlays), gradients, blur, or scale-on-hover; press `scale(0.98)`. Loading = skeleton rows.
Empty state = quiet text on the page ground that names the next action."
