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
- Mono = Geist Mono, CODE ONLY (expressions, hashes, keys, JSON). Everything else Geist Sans + tabular-nums (Geist Sans + Geist Mono via the `geist` package — one family pair, self-hosted).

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
Bulk bar (Linear register)        ← shipped on Approvals
  rows that can be ACTED on in bulk grow a 15px checkbox at the identity's left edge, invisible
  until row-hover or ticked (accent fill + white ✓); any tick floats a bottom-center pill —
  "N selected (NumberFlow) · ✕ · │ · [secondary action] [primary action]" — card fill, hairline,
  lifted shadow, ui-enter on mount. Selection ≠ the rail's focus: ticking never opens the pane.

ShortcutsHelp (`?`)               ← `components/console/shortcuts-help.tsx`
  job  : the discoverability half of keyboard triage — press `?` anywhere in the
         console for the static keyboard map (Lists / Approvals / Everywhere).
  rules: suppressed while typing or when another dialog owns focus; content is
         STATIC (never generated); mounted once in the console layout.

useListNav (keyboard triage)      ← `components/console/use-list-nav.ts`
  job  : ONE keyboard grammar for every list+rail surface: ↓/j next, ↑/k previous, Esc clears.
  rules: pass the FILTERED id order (the walk must match the screen); suppressed while inputs/
         dialogs own focus; scroll-into-view stays the page's own selectedId effect.
  used : Activity, Approvals (+`x` tick, layered Esc), Rules, Rule activity, Trust tiers,
         Reversals, Checkpoints; Run detail keeps its bespoke step-walk (indices, not ids).
  taste: navigation is keyboardable, DECISIONS are not — approve/deny stay clicks.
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

1. **The workbench shell (LAYOUT §11):** 56px icon rail │ 48px top bar (breadcrumb + ⌘K pill) │
   canvas │ optional context rail — ONE continuous surface, panes joined by hairlines (no floats,
   no shadows, no rounded frames). The rail is polymorphic — same slot holds: Approvals decision
   properties, a run's properties, a queue summary when nothing is selected. Width never changes.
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

## The expressive layer (doctrine rev. Jul 2026 — "clean and unique", not just tech)

The original doctrine rationed loudness so hard the console read austere — correct, but anonymous.
The B2B products we benchmark (Attio, Conduit, Linear labels) layer ONE more register on top of the
grayscale: **identity color** and **discrete-property motion**. Both are now sanctioned, with rules:

### 1. Tag — hue-coded category identity (`components/console/tag.tsx`)

- A CATEGORY (action type, connector family, label) may carry a soft pastel plate + matching ink
  (`--plate-*` / `--ink-*`). This is identity color — it lets the eye GROUP rows without reading.
- **Never the status hues.** Green/red/amber stay reserved for verdicts. A tag is what something IS,
  a status dot is how it's DOING. The two registers never share a color.
- **Deterministic**: the hue is hashed from the token (FNV-1a), so `tool_call` is the same color on
  Overview, Activity, and Agent detail, this session and next. Color that moves around is decoration.
- **One tag per row, max.** The rest of the row stays in the gray tiers.
- Code tokens inside a tag keep mono (`issue_refund` is still code, just on a plate now).
- Same plate/ink pairs power identity tiles (the connect-hero doors, onboarding art) — pastel
  plates as ILLUSTRATION material is fine; pastel plates as STATUS is not.

### 2. Discrete-property motion (pure CSS, no JS — `globals.css`)

- `.ui-enter` — anything that MOUNTS (a queue section appearing, popover content) fades + rises in
  via `@starting-style`. No keyframes, no state, no re-render. (Distinct from `.ui-reveal`, the
  existing grid-rows expand/collapse that needs `data-open`.)
- `.rail-reveal` — anything that flips `display` at a breakpoint (the right rail below `lg`)
  transitions the flip via `transition-behavior: allow-discrete` + `@starting-style`, so resizing
  FADES panels in/out instead of popping them. **This is the doctrine for every responsive
  show/hide from now on** — `hidden lg:flex` without a transition is a lint smell.
- Overlays that Radix mounts/unmounts (menus, tooltips, sheets) keep their `data-state` animations;
  the two systems don't overlap. Everything honors `prefers-reduced-motion`.

### 3. The library layer (rev. Jul 2026 — the Emil stack, adopted where it EARNS its place)

Four purpose-built libraries joined the expressive layer. Each is sanctioned for exactly one job;
none replaces a primitive:

- **Sonner** (`components/console/toaster.tsx` → `ConsoleToaster`, mounted once in the shell).
  Toasts confirm MUTATIONS the user can't otherwise see land: approve/deny, saves, reorders, key
  creation. Never for navigation or reads. Success is quiet ledger-speak ("Approved ·
  issue_refund"); failures use `toast.error` and say what was resynced. Interruptible by design.
- **NumberFlow** (`@number-flow/react`). Live metric numbers (Home highlights) ROLL to their new
  value on poll/realtime updates — motion as state indication, never on first paint. Anywhere a
  number updates while the user watches is a NumberFlow candidate; static numbers stay text.
  Approvals is the canonical case: "27 pending" and the bulk bar's "N selected" drain digit by
  digit as decisions land — the count IS the page's progress bar.
- **dnd kit** (Rules reorder). Real sortable drag with gap-opening previews, GPU transforms, a
  4px activation threshold (clicks still select), keyboard reordering, and a lift shadow while
  held. The old HTML5 ghost-image drag is retired; any future reorder surface uses dnd kit.
- **react-virtuoso** (Activity stream). Lists that can exceed ~100 rows virtualize via
  `customScrollParent` (ONE scrollbar — the page's own). This bought a 200-event page with a
  lighter DOM than the old 50.
- **Liveline** (`components/console/live-pulse.tsx`). ONE home: the Connect page's
  "listening…" state, where Liveline's breathing `loading` line morphs into the real
  event-rate line the instant the first request lands — the activation moment made visible.
  That is the bar for using it: the line must ANSWER something ("is my agent wired up?").
  An ambient squiggle proving "the stream is alive" was tried in the Activity queues pane
  and REJECTED — decoration, not information. Dressed down to tokens: accent-derived
  palette, no grid/badge/momentum/scrub. TrendChart owns HISTORICAL analysis. NOTE:
  Liveline timestamps are SECONDS (`Date.now() / 1000`), not ms.

Evaluated and NOT adopted (yet): input-otp (no OTP flow exists yet — planned when 2FA ships),
Leva (dev-tool GUI for prototyping variables, not a product surface — reach for it in throwaway
prototype branches, never in the console).

### 4. What did NOT change

Loudness stays rationed (one primary per view), destructive stays quarantined, status is still a
dot + text, mono is still code-only, and hierarchy still comes from gray tiers. The expressive
layer sits BESIDE the doctrine, never instead of it.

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
