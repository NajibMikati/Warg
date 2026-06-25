# Approvals redesign — proposal (Phase 0 audit gate)

**Status: awaiting approval. No page code written yet.**

The Approvals page is the live demo of warg's whole thesis: intercept the action before it
reaches your tools. The $2,400 Loom & Co hold *is* an approval. Today the page treats that
governance decision like dismissing a notification — a flat vertical stack of 27 near-identical
full cards, each raw-dumping `JSON.stringify(inputs)`, scrolled one at a time. There is no
triage, no priority, no sense of blast radius, and Approve is off-system green.

This proposes a **triage queue with a decide-with-context detail pane**, the minimal read-only
enrichment to power it, and a sanctioned action-color spec to retire the ad-hoc green.

---

## A. Layout — triage queue, not a card stack

**Decision: split-pane (list rail + detail pane), not stacked-list-with-expand.**

```
┌ Approvals · 27 pending · oldest 3h ····················· [agent ▾] ┐
├ Approving arms a one-shot retry … (global explainer, said once)    ┤
├──────────────────────────┬────────────────────────────────────────┤
│ QUEUE (list rail)        │ DETAIL (decide-with-context)            │
│ ─ sort: oldest ▾         │  refund_customer · support-bot          │
│ ▸ 3h  support-bot        │  held 3h ago · session loom-202         │
│   refund  $2,400  ▸rule  │                                         │
│ ▸ 3h  support-bot ×5     │  Matched rule                           │
│   refund  $93     ▸rule  │   amount_usd > 50 · observed 2400        │
│ ▸ 2h  ops-bot            │                                         │
│   delete  table  ▸rule   │  If approved (blast radius)              │
│ …                        │   issue_refund(amount_usd=2400,         │
│                          │     customer=c_88) · executes once      │
│                          │   [view raw ▾]                          │
│                          │                                         │
│                          │  Reversibility                          │
│                          │   compensable · inverse void_refund(…)  │
│                          │   (or: ⚠ irreversible — no inverse)     │
│                          │                                         │
│                          │  Agent trust                            │
│                          │   supervised · 114 tampered / 3k · ↑sug │
│                          │                                         │
│                          │  Reasoning                              │
│                          │   "Customer requested full refund…"     │
│                          │                                         │
│                          │              [ Deny ]  [ Approve ]      │
└──────────────────────────┴────────────────────────────────────────┘
```

**Why split-pane over expand-in-place:**
- The detail is **heavy** (matched rule + blast radius + inverse + agent trust + reasoning).
  Expanding that inline shoves the queue around and destroys the at-a-glance overview that is
  the entire point of triage. With a fixed rail + pane, the reviewer keeps the queue visible
  (what's next, how many, what's urgent) *while* reading one rich view at a time.
- Triage is inherently **cross-item**: sort, group, "is the next one the same?", multi-select.
  Those only work with the list persistently visible.
- It matches the console's established two-region grammar (toolbar + bordered regions, Linear-
  dense), and it's how the rest of the monitor already reads.

**Responsive (per §F right-sizing):**
- **≥1024px:** split — list rail (~360px) left, detail pane right. First row auto-selected.
- **<1024px:** list full-width; selecting a row opens the detail as a **full-width drawer**
  (quick ease-out, occasional action). Back returns to the list.
- The list rail is the queue; the detail pane is the hub that holds context **and** the
  Approve/Deny actions, so one rich view is decided at a time instead of scrolling 27 cards.

---

## B. "What you decide with" — the detail pane

The pane must answer the reviewer's real questions. Sourcing (existing payload vs. enrichment):

| # | What it shows | Source | New work? |
|---|---|---|---|
| 1 | **Matched rule** + observed value that tripped it | `item.rule` (`field operator threshold`, `observed`) — already in `/api/approvals` | none |
| 2 | **Blast radius** — the tool + concrete inputs as a readable key/value summary; raw JSON behind a collapsed `view raw` disclosure | `item.tool_name` + `item.inputs` (already present). Rendered via the existing `previewCall(name, inputs)` / `summarize()` helpers in `lib/reversibility.ts` + `lib/event-format.ts` (no raw `JSON.stringify` in the lead) | new UI only (KV renderer); no API |
| 3 | **The inverse / irreversibility** — name the inverse if reversible/compensable; if irreversible, say so **prominently** (raises the stakes) | reversibility classification keyed by `actionKey(item)` → `{ classification, inverse_action, inverse_preview, note }` | **minimal API enrichment** (see below) |
| 4 | **Agent trust context** — tier + one-line recent history ("114 tampered events", suspended, suggestion) | `GET /api/governance/trust?account_id=` (existing), joined by `agent_id` client-side | none (reuse existing endpoint) |
| 5 | **Reasoning** | `item.reasoning` — already present | none |

### Proposed minimal read-only enrichment (the only API change)

**Add a `reversibility` object per pending item to the `/api/approvals` GET response.** Nothing
else changes.

```ts
// each approvals[] item gains:
reversibility: {
  classification: "idempotent" | "reversible" | "compensable" | "pivot" | "irreversible";
  inverse_action: string | null;     // e.g. "void_refund"
  inverse_preview?: string;          // e.g. 'void_refund(refund_id="re_88")'
  note: string | null;
}
```

**Why this one field, server-side, and why it's safe:**
- It needs the account's reversibility **rule map** joined against each held action's
  `tool_name`/`action_type`. The map loader (`loadRules`) and classifier (`classifyEvent`) are
  **server-only** libs (they call `getStore()`), so this can't be done in the browser without
  re-fetching `/api/reversibility/rules` and re-implementing the default-classification logic.
  Doing it once on the server, reusing the existing helpers, is the minimal, non-duplicative path.
- **Cost is one extra read per GET** — `loadRules(accountId)` over the small
  `reversibility_rules` table, then in-memory classification per item (no per-item query). Cheap
  enough for the 5s poll; cacheable.
- It is **read-only and entirely off the agent request path**: it lives only in the
  `/api/approvals` **GET** handler (the dashboard read), never in the SDK gateway/decision path.
  It changes **no decision semantics** (approve still arms a one-shot retry grant; deny still
  blocks; the held event is never rewritten).

**Trust context deliberately stays a separate client fetch** (no new `/api/approvals` field):
`/api/governance/trust` runs `verifyChain()` over a 3,000-event window — too heavy to fold into
a 5s-polled endpoint. The page fetches it **once** and joins by `agent_id` (the queue's agent
set is tiny). Caveat to surface honestly in the UI: the tampered count is a **recent-window**
figure ("114 tampered / last 3k"), not full lifetime — we'll label it as such, not imply totality.

> Alternative considered and rejected: a new combined `/api/approvals/context?event_id=` route.
> Rejected as over-building — reversibility folds cheaply into the existing GET, and trust already
> has a perfectly good read-only endpoint.

---

## C. Triage affordances

| Affordance | Recommendation | Rationale |
|---|---|---|
| **Sort** | Build now: **oldest** (default — preserves today's "oldest waiting" lead), **highest-value** (by the trigger number — `rule.observed`, falling back to a numeric input like `amount_usd`/`recipients`). Defer **by-rule** as a sort (grouping covers it). | Cheap, pure client-side over loaded items; directly answers "what's urgent / what's biggest." |
| **Agent filter** | Keep the existing `AgentFilter` as-is in the toolbar. | Already wired, already correct; no change. |
| **Group identical** | **Build now.** Collapse pending items sharing `(agent_id, action_type, tool_name, canonical-inputs)` into one row with a count chip ("×5"). Selecting the group shows the shared context once; a single Approve/Deny **iterates the existing decision over each member id**. | This is the direct antidote to "27 near-identical cards." No new decision semantics — just a loop over the existing POST per id. High value, moderate complexity. |

Canonical-inputs key = stable JSON of `inputs` (sorted keys). Grouping is **display + group-apply
only**; each underlying held event still gets its own hash-chained decision event.

---

## D. Batch

**Recommendation: ship safe group-apply now; defer free-form cross-action multi-select.**

- **Now:** the group-apply from §C is the safe batch win — every action in a group is provably
  identical (same agent, tool, inputs), so one decision applying to all is unsurprising. The
  detail pane shows "This applies to 5 identical held actions" with the explicit count before the
  reviewer clicks.
- **Defer:** arbitrary multi-select across *different* actions. Bulk-approving heterogeneous
  high-stakes actions (a $2,400 refund + a table delete in one click) is exactly the accidental
  bulk-approve we must avoid. If we add it later, it must be: explicit checkboxes (nothing
  selected by default), a sticky bar with a clear "Approve N / Deny N" count, and a confirm step
  for N>1. Noted as a fast-follow, not in this build.

No default-selected rows. No "approve all" button.

---

## E. Color / action spec

**Decision: Approve = the primary indigo accent; Deny = the blocked/tampered red (destructive).
Kill `bg-verified` green on the Approve button.**

| Action | Treatment | Token |
|---|---|---|
| **Approve** (primary intent) | filled primary button | `bg-accent text-white`, hover `bg-accent-hover`, focus `ring-accent/50` |
| **Deny** (destructive) | quiet secondary that intensifies to destructive on hover | `border-border text-muted`, hover `border-tampered/40 bg-tampered/10 text-tampered` (this is already today's Deny styling — keep it) |
| Resolved "Approved" caption | text only, status verified | `text-verified` (a *verdict*, not a button — green is fine here) |
| Resolved "Denied" caption | text only | `text-tampered` |

**Why not a sanctioned approve-green button:** warg reserves green as an **integrity verdict**
("verified" — the chain checks out). Painting the Approve *button* green conflates a status truth
("this is verified/good") with an *intent* ("I am taking the approve action"). One-accent doctrine
already gives us the right primitive: indigo carries primary intent everywhere in the console, so
Approve — the primary action on this screen — is indigo. Green stays a verdict (the resolved
"Approved ✓" caption and the integrity pills), never an action. This removes the only one-accent
violation on the page rather than adding a new sanctioned color.

This will be written into DESIGN.md (Phase 2) as the action-color spec so it stops being ad-hoc.

---

## F. Empty / single / few — right-sizing

| State | Render |
|---|---|
| **0 pending** | The existing calm empty state (Tray icon + "Nothing awaiting approval" + the require-approval explainer). Unchanged. |
| **1 pending** | **No queue chrome.** Render the single decide-with-context detail full-width (no list rail, no sort, no group). One action doesn't need a triage UI. |
| **2+ pending** | Full triage: list rail + detail pane (≥1024px) / list + drawer (below). First row auto-selected. Sort + group active. |

The decided strip (recently approved/denied, with retry-grant state) stays above/below the queue
as today, and continues to absorb decisions made elsewhere (Slack) via the existing `decided`
payload + Realtime.

---

## Component contract (shared with marketing — must not break)

`components/marketing/product/showcase-approvals.tsx` renders the **real** `ApprovalCard` from
`approval-card.tsx` with `{ item, busy, onDecide, decided }`, feeding one mock `HELD` action and
toggling pending→decided in place (non-interactive).

**Plan to preserve it:**
- `ApprovalCard` stays the exported, self-contained **detail/decide card** (same
  `{ item, busy, onDecide, decided }` signature) — this is what both the console detail pane and
  the marketing showcase render. The new enrichment (`reversibility`, trust) is passed as
  **optional** props so the card **degrades gracefully** when they're absent (marketing passes
  none, or a mock); existing callers keep working unchanged.
- New, **console-only** pieces: `ApprovalRow` (compact list row) and the page-level
  split-pane/drawer shell. Marketing never imports these.
- `DecidedRow`, `ageSince`, and the `Approval`/`Decided` types stay exported as-is.

So the marketing product page keeps compiling and animating against the same component, while the
console gains the queue around it.

---

## What changes vs. what's preserved

**Changes (presentation + IA + one read-only field):**
- Stacked full cards → triage list rail + decide-with-context detail pane (drawer < 1024px).
- Raw `JSON.stringify(inputs)` lead → readable key/value blast-radius summary; raw behind `view raw`.
- Add inverse/irreversibility callout + agent trust context to the decision surface.
- Approve button green → indigo accent (one-accent fix); Deny stays destructive red.
- Add sort (oldest / highest-value) + group-identical (×count, group-apply).
- `/api/approvals` GET gains a per-item `reversibility` object (read-only, off agent path).

**Preserved (no change):**
- Decision semantics: approve → armed one-shot retry grant; deny → blocked; held event never
  rewritten; hash chain intact.
- Realtime + 5s poll wiring; armed-grant tracking; the decided strip and Slack-decided absorption.
- The honest "arms a one-shot retry" explainer (said once, globally).
- The shared `ApprovalCard` contract with the marketing showcase.
- `prefers-reduced-motion`: no animation on row selection (frequent); a quick ease-out only on
  the occasional drawer open.

---

## Open questions for you

1. **Approve color** — confirm indigo-accent (recommended), or do you want me to add and document
   a dedicated sanctioned "approve" green to the token system instead?
2. **Group-apply now** — OK to build group-identical with single-decision-applies-to-group in
   Phase 1, deferring free-form multi-select batch?
3. **Reversibility enrichment on `/api/approvals` GET** — approve folding the one `reversibility`
   field into the existing read endpoint (vs. a separate client fetch per selection)?

On approval I'll proceed to Phase 1 (build) then Phase 2 (DESIGN.md action-color + decision-surface
spec), with a Before/After table and eslint + build green.
