// One-off: seed RECENT llm_completion evidence (real usage objects, real model
// names) so the Costs page has attributable spend in its 24h/7d/30d windows.
// The old demo data aged out of every range, which left Costs honestly $0.
//
//   ACCOUNTABILITY_API_URL=http://localhost:4000/api/events node examples/seed-costs.mjs
//
// Shape: two agents (the Loom & Co support narrative), sessions spread over the
// last 6 days, each session a plausible run: a couple of model calls with token
// usage plus the tool action they reasoned about. Timestamps are back-dated per
// session via the tracker's `now` override; chain order stays ascending.
import { track } from "../packages/core/dist/esm/index.js";

const ENDPOINT = process.env.ACCOUNTABILITY_API_URL ?? "http://localhost:4000/api/events";

const AGENTS = [
  { id: "clothing-support", authority: "loom-and-co" },
  { id: "returns-triage", authority: "loom-and-co" },
];

// [model, inputTokens, outputTokens] menus per agent — support skews to the
// cheap model with occasional 4o escalations; triage is mini-only.
const CALLS = {
  "clothing-support": [
    ["gpt-4o-mini", 1850, 420],
    ["gpt-4o-mini", 2400, 380],
    ["gpt-4o", 3200, 640],
    ["gpt-4o-mini", 1600, 350],
  ],
  "returns-triage": [
    ["gpt-4o-mini", 1200, 260],
    ["gpt-4o-mini", 950, 210],
  ],
};

const REASONS = [
  "Drafted a reply for a delayed-order inquiry.",
  "Summarized the return policy for a sizing exchange.",
  "Classified the ticket and picked the refund flow.",
  "Wrote the follow-up confirming the exchange label.",
];

function jitter(n, pct = 0.3) {
  return Math.round(n * (1 - pct + Math.random() * 2 * pct));
}

let seeded = 0;
for (let day = 5; day >= 0; day--) {
  for (const agent of AGENTS) {
    // 1–2 sessions per agent per day, denser on recent days.
    const sessions = day <= 1 ? 2 : 1;
    for (let s = 0; s < sessions; s++) {
      const base = new Date();
      base.setDate(base.getDate() - day);
      base.setHours(9 + s * 5, 10 + Math.floor(Math.random() * 40), 0, 0);
      let tick = 0;
      const session = `${agent.id}-${base.toISOString().slice(0, 10)}-${s}-${Math.random().toString(36).slice(2, 6)}`;

      const t = track(
        {},
        {
          agentId: agent.id,
          sessionId: session,
          authority: agent.authority,
          endpoint: ENDPOINT,
          now: () => new Date(base.getTime() + tick++ * 45_000).toISOString(),
        },
      );

      const menu = CALLS[agent.id];
      const n = 2 + Math.floor(Math.random() * (menu.length - 1));
      for (let c = 0; c < n; c++) {
        const [model, inTok, outTok] = menu[c % menu.length];
        const input_tokens = jitter(inTok);
        const output_tokens = jitter(outTok);
        await t.record({
          action_type: "llm_completion",
          tool_name: model,
          inputs: { model },
          reasoning: REASONS[c % REASONS.length],
          outcome: {
            usage: { input_tokens, output_tokens, total_tokens: input_tokens + output_tokens },
          },
          status: "completed",
        });
        seeded++;
      }
    }
  }
}

console.log(`seeded ${seeded} llm_completion events → ${ENDPOINT}`);
