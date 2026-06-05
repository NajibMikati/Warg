"use client";

/*
 * EVENTS — the live evidence feed as a dense, Supabase-style data table with a
 * right slide-in Evidence panel. Integrity is recomputed (not trusted): each
 * visible session's chain is re-verified via /api/verify, and on tamper the
 * panel shows the STORED hash vs the RECOMPUTED hash so the break is concrete.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { computeHash } from "@accountability/core/integrity";
import { StatusPill, IntegrityBadge, type Status } from "./ui";
import styles from "./events.module.css";

interface AgentEvent {
  id: string;
  timestamp: string;
  agent_id: string;
  session_id: string;
  action_type: string;
  tool_name: string | null;
  inputs: Record<string, unknown>;
  reasoning: string | null;
  authority: string;
  outcome: Record<string, unknown>;
  status: Status;
  metadata: Record<string, unknown>;
  prev_hash: string | null;
  hash: string | null;
}

interface VerifyResult {
  valid: boolean;
  brokenAt: number | null;
  byId: Record<string, { valid: boolean; reason?: string }>;
}

const POLL_MS = 3000;
const ACCOUNT = "default";

export default function EventsPage() {
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [verify, setVerify] = useState<Record<string, VerifyResult>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [backend, setBackend] = useState("");
  const [loading, setLoading] = useState(true);

  const [agent, setAgent] = useState("");
  const [status, setStatus] = useState("");
  const [sinceMinutes, setSinceMinutes] = useState("");

  const buildQuery = useCallback(() => {
    const p = new URLSearchParams();
    p.set("account_id", ACCOUNT);
    if (agent.trim()) p.set("agent_id", agent.trim());
    if (status) p.set("status", status);
    if (sinceMinutes) {
      p.set("from", new Date(Date.now() - Number(sinceMinutes) * 60_000).toISOString());
    }
    p.set("limit", "200");
    return p.toString();
  }, [agent, status, sinceMinutes]);

  const load = useCallback(async () => {
    const qs = buildQuery();
    try {
      const res = await fetch(`/api/events?${qs}`, { cache: "no-store" });
      const data = await res.json();
      const evts: AgentEvent[] = data.events ?? [];
      setEvents(evts);
      if (data.backend) setBackend(data.backend);

      const sessions = Array.from(new Set(evts.map((e) => e.session_id)));
      const results = await Promise.all(
        sessions.map(async (sid) => {
          const r = await fetch(`/api/verify?session_id=${encodeURIComponent(sid)}`, {
            cache: "no-store",
          });
          return [sid, (await r.json()) as VerifyResult] as const;
        }),
      );
      const map: Record<string, VerifyResult> = {};
      for (const [sid, r] of results) map[sid] = r;
      setVerify(map);
    } catch {
      /* keep last good state */
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  useEffect(() => {
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  const selected = useMemo(
    () => events.find((e) => e.id === selectedId) ?? null,
    [events, selectedId],
  );

  const integrityOf = (e: AgentEvent): boolean | null =>
    verify[e.session_id]?.byId[e.id]?.valid ?? null;

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div className={styles.titleWrap}>
          <h1 className={styles.title}>Events</h1>
          <span className={styles.subtitle}>Tamper-evident agent action ledger</span>
        </div>
        <div className={styles.headMeta}>
          <span className={styles.live}>
            <span className={styles.liveDot} /> Live
          </span>
          {backend && (
            <span className={styles.backend} title="Storage backend">
              {backend}
            </span>
          )}
        </div>
      </header>

      <div className={styles.filters}>
        <input
          className={styles.input}
          placeholder="Filter agent_id…"
          value={agent}
          onChange={(e) => setAgent(e.target.value)}
        />
        <div className={styles.segment}>
          {(["", "completed", "failed", "blocked", "pending"] as const).map((s) => (
            <button
              key={s || "all"}
              className={`${styles.segBtn} ${status === s ? styles.segActive : ""}`}
              onClick={() => setStatus(s)}
            >
              {s === "" ? "All" : s}
            </button>
          ))}
        </div>
        <select
          className={styles.select}
          value={sinceMinutes}
          onChange={(e) => setSinceMinutes(e.target.value)}
        >
          <option value="">All time</option>
          <option value="5">Last 5 min</option>
          <option value="60">Last hour</option>
          <option value="1440">Last 24 h</option>
        </select>
        <span className={styles.count}>
          {events.length} event{events.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className={styles.tableWrap}>
        <div className={styles.tableHead}>
          <span>Time</span>
          <span>Agent</span>
          <span>Action</span>
          <span>Summary</span>
          <span>Status</span>
          <span>Integrity</span>
        </div>

        <div className={styles.rows}>
          {loading && events.length === 0 ? (
            <div className={styles.empty}>Loading…</div>
          ) : events.length === 0 ? (
            <div className={styles.empty}>
              <div className={styles.emptyMark} />
              <p className={styles.emptyTitle}>waiting for your first event…</p>
              <p className={styles.emptyHint}>
                Point an agent at this endpoint with{" "}
                <code className="mono">track(agent, {"{ endpoint }"})</code> and
                actions will stream in here.
              </p>
            </div>
          ) : (
            events.map((e) => (
              <button
                key={e.id}
                className={`${styles.row} ${selectedId === e.id ? styles.rowSel : ""}`}
                onClick={() => setSelectedId(e.id)}
              >
                <span className={`${styles.cTime} mono`}>{fmtTime(e.timestamp)}</span>
                <span className={`${styles.cAgent} mono`}>{e.agent_id}</span>
                <span className={styles.cAction}>
                  <span className={styles.actionTag}>{e.action_type}</span>
                </span>
                <span className={styles.cSummary}>{summarize(e)}</span>
                <span>
                  <StatusPill status={e.status} />
                </span>
                <span>
                  <IntegrityBadge valid={integrityOf(e)} />
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {selected && (
        <EvidencePanel
          event={selected}
          valid={integrityOf(selected)}
          reason={verify[selected.session_id]?.byId[selected.id]?.reason}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}

function EvidencePanel({
  event,
  valid,
  reason,
  onClose,
}: {
  event: AgentEvent;
  valid: boolean | null;
  reason?: string;
  onClose: () => void;
}) {
  // On tamper, recompute the hash client-side from the stored content so we can
  // show STORED vs RECOMPUTED side by side — concrete proof of the mismatch.
  const [recomputed, setRecomputed] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setRecomputed(null);
    if (valid === false) {
      computeHash(event as never, event.prev_hash)
        .then((h) => alive && setRecomputed(h))
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [event, valid]);

  const policy = (event.outcome as { policy?: Record<string, unknown> })?.policy;

  return (
    <aside className={styles.panel} key={event.id}>
      <div className={styles.panelHead}>
        <span className={styles.panelTitle}>Evidence</span>
        <button className={styles.close} onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>

      <div className={styles.panelBody}>
        <div
          className={`${styles.verdict} ${
            valid === null ? styles.vChecking : valid ? styles.vOk : styles.vBad
          }`}
        >
          <span className={styles.verdictGlyph}>
            {valid === null ? "…" : valid ? "✓" : "✗"}
          </span>
          <div>
            <div className={styles.verdictTitle}>
              {valid === null ? "Verifying…" : valid ? "Verified" : "Tampered"}
            </div>
            <div className={styles.verdictSub}>
              {valid === null
                ? "Recomputing the hash chain"
                : valid
                  ? "Hash chain intact — content untampered"
                  : reason ?? "Hash chain broken"}
            </div>
          </div>
        </div>

        {valid === false && (
          <Field label="Hash mismatch">
            <div className={styles.hashCompare}>
              <div>
                <span className={styles.hashTag}>stored</span>
                <span className={`${styles.hashBad} mono`}>{event.hash}</span>
              </div>
              <div>
                <span className={styles.hashTag}>recomputed</span>
                <span className={`${styles.hashOk} mono`}>{recomputed ?? "…"}</span>
              </div>
            </div>
          </Field>
        )}

        {policy && (
          <Field label="Policy">
            <div className={styles.policyBox}>
              <code className="mono">
                {String(policy.field)} {String(policy.operator)} {String(policy.threshold)}
              </code>
              <span className={styles.policyMode}>{String(policy.decision)}</span>
              {policy.observed !== undefined && (
                <span className={styles.policyObserved}>
                  observed {String(policy.observed)}
                </span>
              )}
            </div>
          </Field>
        )}

        <Field label="Action">
          <span className={styles.actionTag}>{event.action_type}</span>
          {event.tool_name && (
            <span className={`${styles.toolName} mono`}>{event.tool_name}</span>
          )}
        </Field>

        <Field label="Authority">
          <span className={`${styles.authority} mono`}>{event.authority}</span>
        </Field>

        <Field label="Status">
          <StatusPill status={event.status} />
        </Field>

        <Field label="Reasoning">
          {event.reasoning ? (
            <p className={styles.reasoning}>{event.reasoning}</p>
          ) : (
            <span className={styles.none}>— none captured —</span>
          )}
        </Field>

        <Field label="Inputs">
          <Json value={event.inputs} />
        </Field>

        <Field label="Outcome">
          <Json value={event.outcome} />
        </Field>

        <Field label="Chain">
          <div className={styles.chain}>
            <HashRow label="prev" value={event.prev_hash} />
            <HashRow label="hash" value={event.hash} />
          </div>
        </Field>

        <Field label="Identifiers">
          <div className={styles.ids}>
            <IdRow k="event" v={event.id} />
            <IdRow k="session" v={event.session_id} />
            <IdRow k="account" v={String((event.metadata as { account_id?: string })?.account_id ?? "default")} />
            <IdRow k="time" v={event.timestamp} />
          </div>
        </Field>
      </div>
    </aside>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={styles.field}>
      <div className={styles.fieldLabel}>{label}</div>
      <div className={styles.fieldVal}>{children}</div>
    </div>
  );
}
function Json({ value }: { value: unknown }) {
  return <pre className={`${styles.json} mono`}>{JSON.stringify(value, null, 2)}</pre>;
}
function HashRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className={styles.hashRow}>
      <span className={styles.hashKey}>{label}</span>
      <span className={`${styles.hashVal} mono`}>{value ?? "∅ genesis"}</span>
    </div>
  );
}
function IdRow({ k, v }: { k: string; v: string }) {
  return (
    <div className={styles.idRow}>
      <span className={styles.idKey}>{k}</span>
      <span className="mono">{v}</span>
    </div>
  );
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function summarize(e: AgentEvent): string {
  if (e.action_type === "llm_completion") {
    return e.reasoning?.trim() ? truncate(e.reasoning.trim(), 96) : "model decision";
  }
  const target = e.tool_name ?? "action";
  const bits = Object.entries(e.inputs ?? {})
    .filter(([k]) => k !== "account_id")
    .slice(0, 2)
    .map(([k, v]) => `${k}=${short(v)}`)
    .join(", ");
  return bits ? `${target}(${truncate(bits, 76)})` : target;
}
function short(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "object") return Array.isArray(v) ? `[${v.length}]` : "{…}";
  return truncate(String(v), 30);
}
function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
