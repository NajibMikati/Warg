# Linear — Component & Screen Forensics (Reference)

A millimeter-level companion to warg's design system. Built for an AI or engineer who must
*reconstruct* Linear-quality product UI, not just admire it. Product UI only (marketing/flows excluded).

Values are pixel-sampled `[sampled]`, geometrically measured `[measured]`, or `[inferred]`.

---

## 0. The thesis

Linear is a **single primitive, recolored and reshaped by context**. One menu, one row, one chip, one
glyph-system, one highlight. Build the primitives correctly and the whole product falls out almost for free.

Three load-bearing ideas:
1. **Glyph shape encodes entity type; glyph fill encodes state.** Read pre-attentively, before text.
2. **One highlight token** (`#F4F4F4` light) with **inset rounded corners** is the hover/selected state
   in every menu, list, and palette. Learn it once, see it everywhere.
3. **Loudness is rationed.** Indigo `#5E6AD2` appears only where action or "active" lives. Nowhere else.

---

## 1. Dual-theme token system

### Dark surfaces `[sampled]`
| Token | Hex | Role |
|---|---|---|
| page | `#08090A` | absolute background |
| sunken | `#121314` | kanban wells, recessed zones |
| card | `#141516` | issue cards, raised rows |
| raised | `#161718` | composer, floating panels, menus |
| mention | `#232534` | @-mention chip (indigo-tinted) |

Ramp climbs `#08 → #12 → #14 → #16` — each elevation ~2 luminance levels brighter. **Implement
elevation as a luminance scale, not box-shadows.** Up = brighter, in both themes.

### Light surfaces `[sampled]`
| Token | Hex | Role |
|---|---|---|
| canvas | `#FBFBFB` | page |
| sunken | `#ECECEC` | nav, settings rail |
| raised | `#FFFFFF` | menus, cards, palette |
| hover | `#F4F4F4` | selected/hover row |

### The single accent `[sampled]`
`--accent-primary: #5E6AD2` (fills/actions/enabled/Done). Small status glyphs use the lighter tint
`~#888FD9`. One hue, two lightnesses, chosen by size.

### Status-glyph palette `[sampled]`
| State | Color |
|---|---|
| Triage | `#F17B47` orange bidirectional-arrow |
| Backlog | `#EEA15E` orange dashed ring |
| Todo/Planned | neutral grey empty ring |
| In Progress | `#F5CE5E` yellow half-fill |
| In Review | `#67BA64` green ¾-fill |
| Done/Completed | `#868FDD` indigo fill + check |
| Canceled/Duplicate | `#B2BAC6` grey ✕ |

Desaturated so dense mixed lists stay calm. Same hue set serves charts, priorities, and statuses.

---

## 2. The glyph system (signature)

- **Shape = entity type.** Circle → issue. Hexagon → project.
- **Fill-level = progress.** Backlog(dashed) → Todo(empty) → In Progress(half) → In Review(¾) →
  Done(full+✓). Triage and Canceled sit *outside* the ramp (✕ / arrows) to signal "off-track."
- **Sizing:** ~16px lists/menus, ~14px dense rows, ~1.5px stroke. Color on the active arc, neutral track.
- **Build:** one parameterized SVG `<StatusIcon type=... state=... />`, never 14 separate icons.

---

## 3. The menu primitive (everything is this)

Status selector, dropdowns, command palette, context menu, workspace switcher, Display panel — all the
same component, different payloads.

- **Row pitch ~42px** (the product breathes on a 42px row). Container radius ~8px; modals ~12px.
- **Row layout:** `[16px glyph][12px gap][label, flex][trailing meta, right]`.
- **Highlight:** `#F4F4F4` fill, **inset ~6–8px from menu edges, own ~6px radius — floats, never
  touches the menu border.** The most-repeated micro-signature in the product.
- **Four row states:** default (transparent) / hover (inset fill) / selected (inset + ✓) / disabled
  (grey + ▸ submenu arrow).
- **Trailing meta grammar:** single-key chip (`S`) | numeric quick-key (`0`–`7`) | chord as plain text
  (`P then S`) | submenu `▸` | inline current value (muted). Model as
  `{ icon, label, trailing: chip | keys | chord | submenu | value }`.
- **Semantic grouping** by 1px hairline into meaning-clusters. **Delete is always last and alone in its
  own group** — destructive actions spatially quarantined.
- **Submenu** opens right, is *itself the same Menu primitive* (recursive composition).
- **Header input:** borderless filter/command field, thin indigo caret, right-aligned shortcut hint.
  Filter + command + AI handoff share one input. No separate search box.

---

## 4. Component catalog

- **Metadata pill** (filter/property trigger): rounded-full, hairline, `[glyph][6px][label]`. Neutral
  until set. The *trigger* form of the menu.
- **Label pill** (display): rounded-full, hairline, **colored dot + neutral text** (color redundant with
  text, never sole carrier).
- **Toggle-pill set** (multi-select display props): filled grey = on, outlined = off. A pill cloud,
  denser than checkboxes, doubles as a legend.
- **Boolean toggle:** on = `#5E6AD2` fill knob-right; off = grey knob-left. Same indigo = "active."
- **Select:** field + label-left + chevron-right, hairline; opens the Menu.
- **Segmented control:** active segment = `#F4F4F4` inset fill. Same highlight token, reused.
- **Issue card (board):** 2-level surface lift (no border), ~16px pad; `id + avatar / title /
  overflow + label pills`. Overflow `⋯` bottom-left, avatar top-right.
- **Issue row (list):** one 42px row, fixed slots `status/id/title/pills/chips/dates/avatar`, separated
  by rhythm not rules.
- **Kanban column:** `[glyph][title][count] … [+][⋯]` header. **Actions live with the object**, never a
  distant global toolbar.
- **Composer:** raised surface, mono-grey line-icon tool row, **indigo split send-button** (only
  saturated element). @-mentions are inline indigo-tinted chips.
- **Agent = assignee.** The assign dropdown lists humans and agents (`[Agent]` badge) in one flat list.
  `Assignee = Human | Agent`. Agent output renders in **monospace** in the activity stream so machine
  output is typographically distinct without a separate surface.

---

## 5. Composition rules (how components become screens)

1. **Three-zone shell:** fixed ~235px nav (sunken) │ fluid content (canvas) │ fixed ~230px rail. Settings
   swaps to a centered ~720px reading column.
2. **The rail is polymorphic** — same slot holds chart config, Properties, or Insights. Width never
   changes, so the spatial model stays stable.
3. **Actions co-locate with objects** (column +/⋯ on the column, row actions on the row). No global toolbar.
4. **One row rhythm (42px) everywhere.**
5. **Triggers and menus are the same family** (pill = closed, menu = open, anchored to trigger).
6. **Selectors are search-first** (type-to-filter input that also takes commands + AI handoff).
7. **Loud = action or active, rationed:** ~1 primary button + ~1 selected nav row per screen.
8. **Destructive is quarantined** (Delete last, alone).
9. **Theme is a token swap, not a redesign** (geometry/glyphs/spacing/accent shared; only surface ramp
   inverts).
10. **Density is earned by primitive reuse** — nothing bespoke, so nothing needs re-learning.

---

## 6. Why it's good (architectural argument)

- Minimizes the **user's** learning surface: one menu, one row, one glyph rule, one highlight — learn any
  screen, learn them all.
- Minimizes the **engineering** surface: one StatusIcon, Menu, Row, Pill, Toggle, one elevation scale,
  two themes by token swap. The design system is a compression algorithm for the product.
- **Encodes data in form** (shape=entity, fill=progress, dot=color, brighter=elevated) so text stays sparse.
- **Rations attention honestly** — color reserved for data/action; contrast is a budget never overspent.
- **Degrades into density** because every dense element is still a known primitive.
- **Absorbs new capabilities as parameters** (AI agents = a new assignee enum, not a new surface).

**Takeaway: don't design screens, design ~8 primitives and a composition grammar. The screens fall out.**

---

## 7. Primitive spec sheet (build targets)

```
StatusIcon
  props: entity ∈ {issue, project}; state ∈ {triage,backlog,todo,inProgress,inReview,done,canceled}
  shape: issue→circle, project→hexagon
  fill : arc by state (0 / 25 dashed / 50 / 75 / 100%); ✓ on done; ✕ on canceled
  size : 16px default, 14px dense; stroke ~1.5px; active-color from status palette

Menu (powers: selectors, command palette, context menu, switcher, Display popover)
  container: raised surface, ~8px radius, hairline + faint shadow
  header   : optional borderless filter/command input, indigo caret, right shortcut hint
  row      : 42px; [16px icon][12gap][label flex][trailing]
  trailing : chip(single key) | plain(numeric) | text("X then Y") | ▸ | inlineValue | ✓
  states   : default / hover(inset #F4F4F4) / selected(inset + ✓) / disabled(grey + ▸)
  groups   : hairline-separated semantic clusters; destructive isolated last
  submenu  : opens right, recursively a Menu

Pill: metadataTrigger (hairline, glyph+label, opens Menu) | label (dot+text) | toggleProperty (filled=on/outlined=off); rounded-full
Toggle    : track+knob; on=#5E6AD2 fill knob-right; off=grey knob-left
Select    : field + label-left + chevron-right; hairline; opens Menu
Segmented : inset-highlight on active segment (#F4F4F4)
Row(list) : 42px; status/id/title/pills/chips/dates/avatar by fixed slots
Card      : 2-level lift; id+avatar / title / overflow+labels; ~16px pad
Composer  : raised; mono-grey tool row; indigo split send-button; @mention chips
Elevation : single luminance scale; light #FBFBFB→#FFFFFF, dark #08→#12→#14→#16; up=brighter
Accent    : #5E6AD2 (fills/actions/enabled/active) + ~#888FD9 (small glyphs)
```

`[inferred]` values are visual estimates — verify against live CSS before production.
