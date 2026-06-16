/**
 * ──────────────────────────────────────────────────────────────────────────
 *  INGESTION API — /api/events
 * ──────────────────────────────────────────────────────────────────────────
 *
 * POST: accept one event or a batch ({ events: [...] }). For each event we
 *   1. VALIDATE against the universal schema (zod) — reject 400 with clear errors.
 *   2. VERIFY the hash recomputes correctly AND links to the prior event in the
 *      session (the stored session head, then each accepted event in the batch).
 *      A bad link or hash is rejected 409 — we never store unverifiable evidence.
 *   3. STORE via the decoupled storage layer.
 *
 * GET: filter by agent_id, session_id, status, and time range; newest first;
 *   paginated via limit/offset.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import {
  SealedEventSchema,
  computeHash,
  type SealedEvent,
} from "@accountability/core";
import { getStore } from "@/lib/store";
import { resolveIngestAccount } from "@/lib/auth";
import { tryConsumeGrant } from "@/lib/approval-grants";
import { notifyPendingApproval, type PendingNotification } from "@/lib/notify-slack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Accept a single event or a `{ events: [...] }` batch. */
const PostBody = z.union([
  SealedEventSchema,
  z.object({ events: z.array(SealedEventSchema).min(1) }),
]);

export async function POST(request: Request): Promise<NextResponse> {
  // Resolve the API key → owning account (or dev-mode 'default'). Reject unknown
  // or revoked keys. The resolved account attributes every event in this request.
  const auth = await resolveIngestAccount(request);
  if (!auth.ok || !auth.accountId) {
    return NextResponse.json(
      { error: "unauthorized", message: "Missing, invalid, or revoked API key." },
      { status: 401 },
    );
  }
  const accountId = auth.accountId;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_json", message: "Request body is not valid JSON." },
      { status: 400 },
    );
  }

  // 1. VALIDATE
  const parsed = PostBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "validation_failed",
        message: "Event(s) failed schema validation.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const events: SealedEvent[] =
    "events" in parsed.data ? parsed.data.events : [parsed.data];

  const store = getStore();

  // 2. VERIFY hash + linkage, grouped by session (a batch may span sessions).
  const accepted: SealedEvent[] = [];
  const expectedPrevBySession = new Map<string, string | null>();
  // The persisted head per session BEFORE this batch — the slot we will append
  // to atomically in step 3 (so a concurrent writer cannot fork between here
  // and the insert).
  const initialPrevBySession = new Map<string, string | null>();
  // Accepted events grouped by session, in arrival (chain) order.
  const bySession = new Map<string, SealedEvent[]>();

  for (let i = 0; i < events.length; i++) {
    const event = events[i]!;

    // Resolve the expected prev_hash for this session: the in-batch running head
    // if we've already accepted one, else the persisted session head.
    let expectedPrev: string | null;
    if (expectedPrevBySession.has(event.session_id)) {
      expectedPrev = expectedPrevBySession.get(event.session_id)!;
    } else {
      try {
        expectedPrev = await store.sessionHead(event.session_id);
      } catch (err) {
        return NextResponse.json(
          { error: "store_error", message: String(err) },
          { status: 500 },
        );
      }
      initialPrevBySession.set(event.session_id, expectedPrev);
    }

    // 2a. Linkage check.
    if ((event.prev_hash ?? null) !== expectedPrev) {
      return NextResponse.json(
        {
          error: "broken_chain",
          message:
            "Event prev_hash does not link to the current session head.",
          detail: {
            index: i,
            event_id: event.id,
            session_id: event.session_id,
            prev_hash: event.prev_hash,
            expected_prev_hash: expectedPrev,
          },
        },
        { status: 409 },
      );
    }

    // 2b. Hash recomputation check.
    const recomputed = await computeHash(event, expectedPrev);
    if (recomputed !== event.hash) {
      return NextResponse.json(
        {
          error: "hash_mismatch",
          message: "Event hash does not match its content.",
          detail: {
            index: i,
            event_id: event.id,
            stored_hash: event.hash,
            recomputed_hash: recomputed,
          },
        },
        { status: 409 },
      );
    }

    accepted.push(event);
    expectedPrevBySession.set(event.session_id, event.hash);
    const group = bySession.get(event.session_id);
    if (group) group.push(event);
    else bySession.set(event.session_id, [event]);
  }

  // 3. STORE — atomic append per session. appendBatch serializes against
  //    concurrent writers (e.g. the gateway recording mid-run) and rejects a
  //    batch whose head moved since we read it, so the chain can never fork.
  //    Account attribution is column-only; the hashed content is untouched, so
  //    verifyChain stays valid.
  try {
    let inserted = 0;
    for (const [sessionId, group] of bySession) {
      const expectedPrev = initialPrevBySession.get(sessionId) ?? null;
      const res = await store.appendBatch(sessionId, expectedPrev, group, accountId);
      if (res.status === "conflict") {
        return NextResponse.json(
          {
            error: "broken_chain",
            message:
              "The session head moved while this batch was being ingested. " +
              "Re-read the chain head and resend.",
            detail: { session_id: sessionId, expected_prev_hash: expectedPrev },
          },
          { status: 409 },
        );
      }
      inserted += group.length;
    }
    if (auth.keyId) void store.touchApiKey(auth.keyId).catch(() => {});
    // SDK door: the session's declared intent (track({ intent })) rides the
    // x-warg-intent header. Store it once per session (session metadata, not an
    // event field). First write wins; best-effort and never blocks ingest.
    const sdkIntent = request.headers.get("x-warg-intent")?.trim();
    if (sdkIntent) {
      for (const sessionId of bySession.keys()) {
        void store.saveSessionIntent(accountId, sessionId, sdkIntent).catch(() => {});
      }
    }
    // Approve-then-retry (SDK door): an event that declares
    // metadata.approval_id is the retry an approval armed. Consume the grant
    // best-effort so the console shows it as consumed and it can never arm a
    // second execution. Fire-and-forget: never delays the ingest response.
    for (const ev of accepted) {
      const approvalId = (ev.metadata as { approval_id?: string })?.approval_id;
      if (typeof approvalId === "string" && approvalId.length > 0) {
        const tool = ev.tool_name && ev.tool_name.length > 0 ? ev.tool_name : ev.action_type;
        void tryConsumeGrant(
          accountId,
          ev.agent_id,
          tool,
          (ev.inputs ?? {}) as Record<string, unknown>,
          ev.id,
        );
      }
      // SDK door: an event arriving with status "pending" is a hold — post the
      // Slack approval card. Fire-and-forget; never delays the ingest response.
      if (ev.status === "pending") {
        notifyPendingApproval(accountId, {
          id: ev.id,
          agent_id: ev.agent_id,
          action_type: ev.action_type,
          tool_name: ev.tool_name,
          inputs: (ev.inputs ?? {}) as Record<string, unknown>,
          rule: (ev.outcome as { policy?: PendingNotification["rule"] })?.policy ?? null,
        });
      }
    }
    return NextResponse.json(
      { ok: true, inserted, account: accountId, backend: store.backend },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const params = url.searchParams;

  const limit = clampInt(params.get("limit"), 50, 1, 500);
  const offset = clampInt(params.get("offset"), 0, 0, Number.MAX_SAFE_INTEGER);

  // Multi-select categories arrive as repeated params (agent_id=a&agent_id=b).
  const nonEmpty = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean);
  const agentIds = nonEmpty(params.getAll("agent_id"));
  const actionTypes = nonEmpty(params.getAll("action_type"));
  const statuses = nonEmpty(params.getAll("status"));

  try {
    const result = await getStore().query({
      account_id: params.get("account_id") ?? undefined,
      session_id: params.get("session_id") ?? undefined,
      agent_ids: agentIds.length > 0 ? agentIds : undefined,
      action_types: actionTypes.length > 0 ? actionTypes : undefined,
      statuses: statuses.length > 0 ? statuses : undefined,
      search: params.get("q") ?? undefined,
      from: params.get("from") ?? undefined,
      to: params.get("to") ?? undefined,
      limit,
      offset,
    });
    return NextResponse.json({
      events: result.events,
      total: result.total,
      limit,
      offset,
    });
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

function clampInt(
  raw: string | null,
  fallback: number,
  min: number,
  max: number,
): number {
  const n = raw == null ? NaN : Number.parseInt(raw, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
