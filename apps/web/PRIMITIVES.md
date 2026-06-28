# warg — PRIMITIVES.md (build spec)

The lesson from LINEAR-FORENSICS.md, applied to warg: **don't design screens, design ~8 primitives
and a composition grammar. The screens fall out.** Build these primitives once; every console page
(Approvals, Costs, Runs, Agents, Checkpoints, Reversals) becomes a thin composition of them and is
correct-by-construction — not hand-styled, so it can't drift back into boxy/inconsistent.

This supersedes per-screen styling. Pair with DESIGN.md (tokens, type scale, font role).

> **The spec describes the code, not the original plan.** When a primitive ships, its entry here is
> updated to match the shipped component before anything composes on it. If this doc and a signed-off
> component disagree, the component is right — fix the doc, never the reverse.

---

## warg's adaptation of Linear's three load-bearing ideas

1. **State is the only visual channel; shape is constant.** Every StatusGlyph is one shape (a circle);
   `state` (integrity/decision) drives color + mark. `entity` is an optional, non-shaping prop kept for a
   possible future mixed view. Make state pre-attentive — readable across a dense list without reading words.
2. **One highlight token, inset.** A faint wash (`bg-foreground/[0.04]` hover, `bg-accent/[0.06]`
   selected) with inset rounded corners that floats inside the container, never touching its border.
   Same token in every list, menu, and segmented control.
3. **Loudness is rationed.** warg's indigo `#5B5BD6` appears only on action/active/verified-positive.
   ~1 primary action + ~1 selected nav row per screen. Everything else is grayscale.

---

## warg surfaces & accent (from DESIGN.md, restated)

- Light ground: warm off-white `~#FCFBF9` canvas → `#FFFFFF` raised. Elevation = luminance, not shadow.
- Accent: indigo `#5B5BD6` (actions/active/verified) + a lighter tint for small status glyphs.
- Mono = Geist Mono, CODE ONLY (expressions, hashes, keys, JSON). Everything else Inter + tabular-nums.

### warg status palette (replaces Linear's workflow states)
Map warg's integrity/decision states to a desaturated, calm palette (color = meaning, never decoration):
| warg state | role | suggested hue |
|---|---|---|
| verified | positive / safe | restrained green |
| pending / held | attention / waiting | amber |
| tampered / blocked / denied | danger | red |
| reversed / completed | resolved (past-tense) | neutral grey (never indigo) |
| neutral / inactive | default | grey |

---

## The 8 warg primitives (build targets)

```
StatusGlyph                       ← warg's signature, adapted from Linear's StatusIcon
  props: state ∈ {verified, pending, held, tampered, blocked, reversed, neutral};
         entity ∈ {event, run, checkpoint} OPTIONAL + non-shaping (future mixed view only)
  shape: ONE circle for all entities — state is the only visual channel (shape carries no info
         when every row on a page is the same entity, and the three shapes converge at 14px)
  fill : color + mark from warg status palette on the active mark; neutral track
         verified→check, tampered→✕, blocked→alert(!), held→half-fill, pending→dashed,
         reversed→undo mark (NEUTRAL GREY text-muted, never indigo), neutral→empty ring
  size : 16px default, 14px dense; stroke ~1.5px
  build: ONE parameterized SVG component. Never ship N separate status icons.

Menu                              ← one component powers ALL of these:
  powers: agent filter, status/range selectors, rule picker, command palette (⌘K),
          workspace switcher, any context menu
  container: raised surface, ~8px radius, hairline (no shadow on static; faint only when floating)
  header   : optional borderless filter/command input; indigo caret; right-aligned shortcut hint.
             ONE input = filter + command + (future) AI handoff. No separate search box.
  row      : ~40px; [16px glyph][12gap][label flex][trailing]
  trailing : key-chip | numeric | "X then Y" chord text | ▸ submenu | inline value | ✓ selected
  states   : default(transparent) / hover(inset wash) / selected(inset + ✓) / disabled(grey + ▸)
  groups   : hairline-separated semantic clusters; DESTRUCTIVE isolated last, alone
  submenu  : opens right, recursively a Menu

Pill                              ← closed-state trigger + display chip
  variants: trigger (hairline, glyph+label, opens a Menu)
          | label (hairline, colored DOT + neutral text — color redundant with text)
          | toggle (filled=on / outlined=off, for multi-select property clouds)
  shape   : rounded-full
  NOTE: this REPLACES warg's current filled-background status pills. Status becomes a dot + text,
        not a colored block. Big part of the "less boxy / more Linear" feel.

Button
  variants: primary (indigo solid, = Approve/Confirm) | neutral (hairline outline, secondary)
          | ghost (text + wash on hover) | danger (QUIET outline → red on hover, = Deny/Delete default)
          | dangerSolid (filled red, true destructive CONFIRM only — rare) | link
  sizes   : sm / md / lg / icon; flat; hairline; :active scale 0.98; ease-out; no shadow
  rule    : Approve = primary indigo (NOT green). Deny = danger (quiet outline), never a filled
            red sitting beside Approve; reserve dangerSolid for standalone destructive confirms.

Toggle    : track+knob; on = #5B5BD6 fill knob-right; off = grey knob-left
Select    : field + label-left + chevron-right; hairline; opens Menu
Segmented : active segment = inset wash (#5B5BD6/[0.06] or foreground/[0.04]); the range control uses this
Row (ListRow)                     ← already shipped; formalize to spec
  one ~42px row; identity slot (flex, truncates) + properties slot (firm chips, wrap);
  hairline divider between rows — NO per-row box; whole row is the target; hover/selected = the wash.
```

Hover-to-learn (DefinedTerm / InfoHint)   ← `components/console/info-hint.tsx`
  job  : any domain term teaches itself on hover/focus, the way Stripe & Linear do —
         a STATIC, instant, non-interactive definition. NO LLM, no network, free.
  parts: <DefinedTerm term="compensable">Compensable</DefinedTerm> — dotted-underline
         word, reveals its glossary entry; renders children plainly if term unknown
         (always safe to wrap).
         <InfoHint term="hash chain" /> — a quiet muted "?" beside a label.
  data : one plain-English sentence per term in `lib/glossary.ts` (integrity,
         reversibility classes, run/step/agent, cost, trust tier…). Add a term there,
         then wrap it anywhere. Built on the existing Radix Tooltip.
  rule : hover = read-only definition (tooltip). Anything INTERACTIVE or record-
         specific is NOT a hover — it is the Ask-warg agent on explicit click
         (askWarg(prompt) → cheap Haiku call, on demand only).

Plus two cross-cutting tokens (not components but enforced):
```
Elevation : luminance scale — warm-paper #FCFBF9 → #FFFFFF raised. NEVER express depth as a box-shadow.
Highlight : the single inset wash — hover bg-foreground/[0.04], selected bg-accent/[0.06] + 2px accent
            left-edge on persistent-list selection. Inset, floats, never touches the container border.
```

---

## Composition grammar (how warg screens are assembled)

1. **Three-zone shell:** fixed nav (sunken) │ fluid content (canvas) │ fixed context rail. The rail is
   polymorphic — same slot holds: Approvals decision properties, a run's properties, a queue summary
   when nothing is selected. Width never changes.
2. **Properties are one repeating label→value row grammar** (Select/Pill/value), identical across
   Approvals, Run detail, Agent detail. Learn once, works everywhere.
3. **Actions co-locate with their object** (row actions on the row, group actions on the group header).
   No distant global toolbar.
4. **One row rhythm (~42px) everywhere** — lists, menus, nav.
5. **Triggers and menus are one family** — Pill (closed) opens Menu (open), anchored to it.
6. **Selectors are search-first** — every filter/picker opens with a type-to-filter input.
7. **Grouping** = a quiet header row + count + triangle disclosure; instances flow underneath on the
   page. NO box around the group. A lone group defaults expanded. Let the reviewer choose the group-by
   dimension where it helps (e.g. Approvals by agent / rule / action / value-band).
8. **Time-based pages group by date** (Activity, Runs, Reversals, Checkpoints): Today / Yesterday / date.
9. **Dual register** (serve developer AND no-code user): plain-language Inter line LEADS; mono machine
   detail SUPPORTS beneath. Never mono alone; never make a non-technical user parse code to decide.
10. **Agent = actor, like Linear's Agent-as-assignee.** Agent actions render in the same row grammar
    with an agent marker; machine output in mono. warg is an agent-accountability product — this is the
    native model, not a bolt-on.
11. **Loud rationed; destructive quarantined; no boxes — hairline dividers + the wash do the work;
    hierarchy from gray tiers, not borders or bold.**

---

## Build order (give Cursor one phase at a time, audit-gated)

1. **Tokens + StatusGlyph + Highlight wash** — the pre-attentive + interaction foundation.
2. **Menu + Pill + Select + Segmented + Toggle** — the one-selector family (kills "lost in the sauce").
3. **Button + Row formalization** — actions + the 42px row rhythm.
4. **Recompose screens FROM primitives** — Approvals first (three-zone + properties rail + group-by),
   then Costs, Runs, Agents, Checkpoints. Each screen becomes a thin composition; boxiness disappears
   because nothing is hand-styled anymore.

After step 1–3, the screens in step 4 are short and correct-by-construction. That is the whole point:
fix primitives, not screens.
