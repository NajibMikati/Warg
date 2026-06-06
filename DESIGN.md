# Warg Console — Design System

The enforced design system for the **console** (the dashboard at `/console`). Docs
(`/docs`, Nextra) are out of scope. Every console screen must obey this document.

The system is copied from the specific techniques **Supabase Studio**, **Linear**,
and **Stripe** use — same stack as us (Next.js + Tailwind + shadcn/ui + Radix). This
is product-UI craft: dense, calm, grounded, monochrome with color only where it
communicates. Tokens live in `apps/web/app/globals.css`; Tailwind names in
`apps/web/tailwind.config.ts`.

---

## 1. Color — four-level greyscale, color only when it communicates

The single-flat-grey look is the #1 "AI" tell. Text uses **four** explicit levels;
use all of them.

### Text (four levels)

| Token        | Tailwind        | Light     | Dark      | Use                                                         |
| ------------ | --------------- | --------- | --------- | ----------------------------------------------------------- |
| foreground   | `text-foreground` | `#171717` | `#ededed` | Primary text: page titles, key values, active rows          |
| secondary    | `text-secondary`  | `#404040` | `#b4b4b8` | Body values, table cell content, things you read            |
| muted        | `text-muted`      | `#717171` | `#8a8a8f` | Secondary/supporting text, descriptions, inactive nav       |
| faint        | `text-faint`      | `#a1a1a1` | `#646469` | Least-important: type tags, row numbers, footnotes, hints   |

### Brand & semantic — exactly one accent, color only on status/actionable

- **Indigo** (`--accent`, `text-accent`/`bg-accent`) = brand / active / primary action
  **only**. There is exactly one accent in the product. Never decorative.
- **Semantic = status only**: `verified` green, `tampered` red, `failed` red,
  `blocked` amber, `pending` grey. Used on status pills, the integrity badge, KPI
  status. Never for decoration.
- Everything else is **monochrome** (GitHub-table style). No decorative color.

### Surfaces — elevation by 1px borders + base/card contrast, NOT shadows

| Token         | Tailwind            | Light     | Dark      | Use                                  |
| ------------- | ------------------- | --------- | --------- | ------------------------------------ |
| background    | `bg-background`      | `#f9fafb` | `#18181b` | Page base — the ground everything sits on |
| surface       | `bg-surface`         | `#f4f4f5` | `#202023` | Toolbars, headers, footer status bar, sidebar |
| card          | `bg-card`            | `#ffffff` | `#1e1e21` | Raised content: KPI cards, panels, rows-on-base |
| border        | `border-border`      | `#e7e7e9` | `#2d2d30` | Near-invisible hairline — the primary divider |
| border-strong | `border-border-strong` | `#d4d4d6` | `#404043` | Hover/active border, emphasis        |

Card `#fff` on base `#f9fafb` gives subtle elevation **without** shadows. Hierarchy
comes from 1px borders + spacing, never drop-shadows. (One exception: the slide-in
Evidence panel and modals may use a single soft shadow for layering — they float
above the app by design.)

---

## 2. Typography — tuned Inter + explicit tiers

Fonts are loaded with `next/font`: **Inter** (`--font-sans`), **JetBrains Mono**
(`--font-mono`). Raw Inter reads generic; tuning makes it read like Linear.

- **Tuning** (set on `body` in globals.css): `font-feature-settings: "cv02","cv03","cv04","cv11"`,
  `font-variant-numeric: tabular-nums`, base `letter-spacing: -0.006em`.
- **Headings** get tight tracking: `-0.01em` to `-0.02em` (`tracking-tight` /
  `tracking-tighter`).
- **`tabular-nums` everywhere**: applied globally on `body` so every digit aligns and
  numbers never jitter on live updates — events table, counts, amounts, KPIs, hashes.

### Tiers — reusable components in `components/ui/typography.tsx`

| Component        | Spec                                                      | Use                            |
| ---------------- | --------------------------------------------------------- | ------------------------------ |
| `<PageTitle>`    | 18px, semibold, `tracking-tight`, foreground              | Screen title                   |
| `<SectionLabel>` | 12px, UPPERCASE, `letter-spacing: 0.05em`, muted, medium  | Group/section headers          |
| `<BodyValue>`    | 14px, foreground (or secondary)                           | The value a user reads         |
| `<Secondary>`    | 13px, muted                                               | Supporting/help text           |
| `<Mono>`         | JetBrains Mono, tabular-nums                              | **All** technical values       |

**Monospace** is mandatory for technical values: ids, hashes, `agent_id`s, amounts,
timestamps, code, schema names.

---

## 3. Spacing — strict 4 / 8 / 12 / 16 / 24 / 32 / 48 on an 8px baseline

Use only these steps (Tailwind `1 / 2 / 3 / 4 / 6 / 8 / 12`). No arbitrary margins.
- Sidebar secondary panel: **240px** (icon rail 56px).
- Density over whitespace — power users want data. Toolbars 40px, table rows 40–44px,
  KPI cards padded `16px` (`p-4`). Calm chrome, dense data.

---

## 4. Motion — tight tokens only

| Duration | Use                                               |
| -------- | ------------------------------------------------- |
| 150ms    | Hover / color / background tint                   |
| 300ms    | State change, panel/drawer, disclosure            |
| 500ms    | Page-level transitions                            |

Easing: `ease-out` (`cubic-bezier(0.23,1,0.32,1)`) for entrances; drawer uses
`cubic-bezier(0.32,0.72,0,1)`. Always honor `prefers-reduced-motion`. Never animate
`all`; only the properties that change.

---

## 5. NEGATIVE RULES (enforced strictly — this is what removes the "AI" look)

- **NO scale on hover or press.** Hover = **background tint only**. Press = no transform.
- **NO** bounce / spring / overshoot.
- **NO** shadow change on hover.
- **NO** glassmorphism / `backdrop-blur` as decoration.
- **NO** gradients.
- **NO** glow / colored shadows.
- **NO** decorative color — color only on status + actionable elements.
- **NO** content floating in an empty canvas — every screen is **grounded** (a header,
  a bordered container, a base surface; no card alone in a void).
- **NO** more than one accent (indigo only).
- **NO** rounding everything — radii are `sm 4px / md 6px / lg 8px`; pills excepted.

---

## 6. Component recipes (states reference the tokens above)

All interactive elements get a **`focus-visible`** ring (keyboard focus only),
distinct from mouse. Hover is a background tint. Use Radix **`data-state`** for
open/checked/active styling, not ad-hoc classes.

**Button**
- default: `bg-primary text-primary-foreground` (primary) / `text-muted` (ghost)
- hover: darken bg / `bg-foreground/5` tint — **no transform, no shadow**
- focus-visible: `ring-2 ring-accent/50`
- active: same as hover (no scale)
- disabled: `opacity-50 pointer-events-none`
- loading: spinner replaced by **skeleton** at the container level, or inline label
  ("Saving…") with the button disabled

**Card**: `bg-card border border-border rounded-lg p-4`; hover (if interactive) =
`bg-foreground/[0.02]` + `border-border-strong`. No shadow.

**Input**: `h-9 bg-background border border-border`; focus-visible:
`border-accent ring-2 ring-accent/30`; error: `border-tampered`; disabled: `opacity-60`.

**Badge**: bordered chip; status badges carry a single leading dot + semantic color.
Integrity badge is high-contrast (verified green / tampered red) and must not regress.

**Table**: 1px grid lines, surface header, row hover = `bg-foreground/[0.03]`, selected
= `bg-accent/[0.07]`, row numbers in `text-faint tabular-nums`. **Skeleton rows** while
loading.

**Modal / Sheet**: Radix Dialog/Sheet; overlay fade (200ms), content from `data-state`;
one soft shadow allowed (it floats above the app).

---

## 7. Specific techniques (copied from the pros)

- **Skeleton screens, never spinners** — grey placeholder rows/cards in the content's
  shape while loading (`components/ui/skeleton.tsx`). (Linear)
- **Optimistic UI** — policy toggle, approve/deny, theme switch update instantly, then
  reconcile with the server. (Linear)
- **focus-visible rings** on every interactive element; keyboard focus ≠ mouse. (Stripe/Linear)
- **`data-state` styling** — drive hover/open/checked off Radix `data-state`. 
- **Empty states with a next action** — "No agents yet — connect one →", never bare
  "no data".
- **Two-tier sidebar** (thin icon rail + expandable labeled panel) + **bottom status
  bar** (`schema · N rows · live`) in mono. (Supabase Studio)
- **Keyboard hints** — show the hotkey in `text-faint` beside actions that have one. (Linear)

---

## 8. Microcopy — plain, precise, technical voice

Banned words: *amazing, unleash, incredible, seamless, effortless, supercharge,
magical, delight*. Write like an engineer documenting a system: "Verify the hash
chain", "No agents yet — connect one", "3 of 12 tampered". State facts and next steps.
