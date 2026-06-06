"use client";

/*
 * Governance Canvas editor — the drag-and-drop guardrail builder.
 *
 * Three-pane: node palette (left), React Flow canvas (center, dot grid), and a
 * config panel that slides in from the right when a node or edge is selected.
 * The graph compiles live (lib/governance-compile) to the SAME policy-rule shape
 * the engine enforces; the compiled rules + validation diagnostics are shown so
 * the operator can see exactly what will be enforced. Live mode replays recent
 * real events through the graph and badges each edge with how many took it.
 */

import "@xyflow/react/dist/style.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
} from "@xyflow/react";
import {
  Lightning,
  Funnel,
  CheckCircle,
  Prohibit,
  Hourglass,
  Bell,
  Note,
  Trash,
  Broadcast,
  FloppyDisk,
  Warning,
  XCircle,
  Info,
  Plus,
} from "@phosphor-icons/react";
import { nodeTypes, OUTCOME_META } from "./nodes";
import {
  asGraph,
  compileFlow,
  evaluateTraffic,
  type FlowEventLike,
  type FlowGraph,
  type Outcome,
  type PolicyOperator,
} from "@/lib/governance-compile";
import type { StoredFlow } from "@/lib/store";
import { cn } from "@/lib/utils";

const OPERATORS: PolicyOperator[] = [">", ">=", "<", "<=", "==", "!="];

let seq = 0;
const nid = (k: string) => `${k}_${Date.now().toString(36)}_${seq++}`;

function defaultData(kind: string, outcome?: Outcome) {
  if (kind === "trigger") return { actionType: "", agentId: "" };
  if (kind === "condition") return { field: "amount_usd", operator: ">=" as PolicyOperator, value: 1000 };
  return { outcome: outcome ?? "block" };
}

function toGraph(nodes: Node[], edges: Edge[]): FlowGraph {
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      type: n.type as FlowGraph["nodes"][number]["type"],
      position: n.position,
      data: n.data as FlowGraph["nodes"][number]["data"],
    })),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle,
      targetHandle: e.targetHandle,
    })),
  };
}

/* ── Palette ─────────────────────────────────────────────────────────────── */
const PALETTE: { kind: string; outcome?: Outcome; label: string; icon: typeof Lightning; tone?: string }[] = [
  { kind: "trigger", label: "Trigger", icon: Lightning },
  { kind: "condition", label: "Condition", icon: Funnel, tone: "text-accent" },
  { kind: "outcome", outcome: "allow", label: "Allow", icon: CheckCircle, tone: "text-verified" },
  { kind: "outcome", outcome: "block", label: "Block", icon: Prohibit, tone: "text-blocked" },
  { kind: "outcome", outcome: "require_approval", label: "Require approval", icon: Hourglass, tone: "text-pending" },
  { kind: "outcome", outcome: "alert", label: "Alert", icon: Bell, tone: "text-accent" },
  { kind: "outcome", outcome: "log", label: "Log", icon: Note, tone: "text-muted" },
];

function Editor({
  flow,
  accountId,
  onChanged,
}: {
  flow: StoredFlow;
  accountId: string;
  onChanged: () => void;
}) {
  const initial = asGraph(flow.graph);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(initial.nodes as unknown as Node[]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges as unknown as Edge[]);
  const [name, setName] = useState(flow.name);
  const [enabled, setEnabled] = useState(flow.enabled);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [live, setLive] = useState(false);
  const [events, setEvents] = useState<FlowEventLike[]>([]);
  const wrapper = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition } = useReactFlow();

  const markDirty = useCallback(() => setDirty(true), []);

  // Compile live → rules + diagnostics (the real enforcement preview).
  const { rules, diagnostics } = useMemo(
    () => compileFlow(toGraph(nodes, edges), { flowId: flow.id, flowName: name }),
    [nodes, edges, flow.id, name],
  );
  const errors = diagnostics.filter((d) => d.level === "error");
  const warnings = diagnostics.filter((d) => d.level === "warning");

  // Live traffic from real events.
  const traffic = useMemo(
    () => (live ? evaluateTraffic(toGraph(nodes, edges), events) : null),
    [live, nodes, edges, events],
  );

  useEffect(() => {
    if (!live) return;
    let alive = true;
    const load = () =>
      fetch(`/api/events?account_id=${accountId}&limit=300`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => alive && setEvents((d.events ?? []) as FlowEventLike[]))
        .catch(() => {});
    void load();
    const t = setInterval(load, 10000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [live, accountId]);

  const styledEdges = useMemo(
    () =>
      edges.map((e) => {
        const count = traffic?.edgeCounts[e.id] ?? 0;
        return {
          ...e,
          animated: live && count > 0,
          selected: e.id === selectedEdge,
          label: live && count > 0 ? String(count) : undefined,
        };
      }),
    [edges, traffic, live, selectedEdge],
  );

  const selectedNode = nodes.find((n) => n.id === selectedId) ?? null;

  /* ── mutations ── */
  const patchNodeData = useCallback(
    (id: string, patch: Record<string, unknown>) => {
      setNodes((ns) =>
        ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)),
      );
      markDirty();
    },
    [setNodes, markDirty],
  );

  const addNode = useCallback(
    (kind: string, outcome: Outcome | undefined, position: { x: number; y: number }) => {
      const id = nid(kind);
      setNodes((ns) => ns.concat({ id, type: kind, position, data: defaultData(kind, outcome) } as Node));
      setSelectedId(id);
      markDirty();
    },
    [setNodes, markDirty],
  );

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const raw = event.dataTransfer.getData("application/warg-node");
      if (!raw) return;
      const { kind, outcome } = JSON.parse(raw) as { kind: string; outcome?: Outcome };
      const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      addNode(kind, outcome, position);
    },
    [screenToFlowPosition, addNode],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      setEdges((es) => addEdge({ ...c, id: nid("e") }, es));
      markDirty();
    },
    [setEdges, markDirty],
  );

  const deleteNode = useCallback(
    (id: string) => {
      setNodes((ns) => ns.filter((n) => n.id !== id));
      setEdges((es) => es.filter((e) => e.source !== id && e.target !== id));
      setSelectedId(null);
      markDirty();
    },
    [setNodes, setEdges, markDirty],
  );

  /* ── persistence ── */
  const save = useCallback(async () => {
    setSaving(true);
    try {
      await fetch("/api/governance/flows", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: flow.id,
          account_id: accountId,
          name,
          graph: toGraph(nodes, edges),
        }),
      });
      setDirty(false);
      onChanged();
    } finally {
      setSaving(false);
    }
  }, [flow.id, accountId, name, nodes, edges, onChanged]);

  const toggleEnabled = useCallback(async () => {
    const next = !enabled;
    setEnabled(next);
    await fetch("/api/governance/flows", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: flow.id, account_id: accountId, enabled: next }),
    });
    onChanged();
  }, [enabled, flow.id, accountId, onChanged]);

  const enforcedCount = rules.length;
  const canEnable = errors.length === 0 && enforcedCount > 0;

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-3">
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            markDirty();
          }}
          className="min-w-0 max-w-[260px] flex-1 rounded-md bg-transparent px-1.5 py-1 text-[13px] font-semibold text-foreground outline-none hover:bg-foreground/[0.04] focus:bg-foreground/[0.05]"
          aria-label="Flow name"
        />
        <span className="font-mono text-[11px] text-faint">v{flow.version}</span>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLive((v) => !v)}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-md border px-2 text-[12px] transition-colors",
              live
                ? "border-accent/40 bg-accent/10 text-accent"
                : "border-border text-muted hover:bg-foreground/[0.04] hover:text-foreground",
            )}
          >
            <Broadcast size={14} weight={live ? "fill" : "regular"} />
            Live
          </button>
          <button
            type="button"
            onClick={toggleEnabled}
            disabled={!enabled && !canEnable}
            title={!enabled && !canEnable ? "Fix errors and add an enforcing outcome to enable" : undefined}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-md border px-2 text-[12px] transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              enabled
                ? "border-verified/40 bg-verified/10 text-verified"
                : "border-border text-muted hover:bg-foreground/[0.04] hover:text-foreground",
            )}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", enabled ? "bg-verified" : "bg-muted")} />
            {enabled ? "Enabled" : "Disabled"}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || !dirty}
            className="flex h-7 items-center gap-1.5 rounded-md bg-accent px-2.5 text-[12px] font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            <FloppyDisk size={14} weight="fill" />
            {saving ? "Saving…" : dirty ? "Save" : "Saved"}
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Palette */}
        <div className="flex w-[200px] shrink-0 flex-col gap-1 overflow-y-auto border-r border-border bg-surface p-3">
          <div className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-faint">
            Palette
          </div>
          <p className="px-1 pb-2 text-[11px] leading-relaxed text-muted">
            Drag onto the canvas. Connect a condition’s match / no-match handle to branch.
          </p>
          {PALETTE.map((p) => (
            <div
              key={p.label}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(
                  "application/warg-node",
                  JSON.stringify({ kind: p.kind, outcome: p.outcome }),
                );
                e.dataTransfer.effectAllowed = "move";
              }}
              onDoubleClick={() => addNode(p.kind, p.outcome, { x: 120, y: 80 + Math.random() * 200 })}
              className="flex cursor-grab items-center gap-2 rounded-md border border-border bg-card px-2.5 py-2 text-[12.5px] text-foreground transition-colors hover:border-border-strong active:cursor-grabbing"
            >
              <p.icon size={15} className={p.tone ?? "text-muted"} weight="regular" />
              {p.label}
            </div>
          ))}
        </div>

        {/* Canvas */}
        <div ref={wrapper} className="warg-flow relative min-w-0 flex-1 bg-background">
          <ReactFlow
            nodes={nodes}
            edges={styledEdges}
            nodeTypes={nodeTypes}
            onNodesChange={(c) => {
              onNodesChange(c);
              if (c.some((x) => x.type === "position" || x.type === "remove")) markDirty();
            }}
            onEdgesChange={(c) => {
              onEdgesChange(c);
              if (c.some((x) => x.type === "remove")) markDirty();
            }}
            onConnect={onConnect}
            onDrop={onDrop}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
            }}
            onNodeClick={(_, n) => {
              setSelectedId(n.id);
              setSelectedEdge(null);
            }}
            onEdgeClick={(_, e) => {
              setSelectedEdge(e.id);
              setSelectedId(null);
            }}
            onPaneClick={() => {
              setSelectedId(null);
              setSelectedEdge(null);
            }}
            fitView
            proOptions={{ hideAttribution: true }}
            defaultEdgeOptions={{ type: "smoothstep" }}
            className="bg-background"
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="rgb(var(--border-strong) / 0.5)" />
            <Controls showInteractive={false} position="bottom-left" />
          </ReactFlow>

          {/* Config / detail slide-in panel (evidence-panel feel) */}
          <SlideIn open={Boolean(selectedNode) || Boolean(selectedEdge)}>
            {selectedNode ? (
              <NodeConfig
                node={selectedNode}
                onChange={(patch) => patchNodeData(selectedNode.id, patch)}
                onDelete={() => deleteNode(selectedNode.id)}
              />
            ) : selectedEdge ? (
              <EdgeDetail
                edgeId={selectedEdge}
                live={live}
                eventIds={traffic?.edgeEvents[selectedEdge] ?? []}
                events={events}
              />
            ) : null}
          </SlideIn>
        </div>
      </div>

      {/* Validation / compile status bar */}
      <ValidationBar
        rules={enforcedCount}
        errors={errors}
        warnings={warnings}
        infos={diagnostics.filter((d) => d.level === "info")}
        compiled={rules}
      />
    </div>
  );
}

/* ── Slide-in panel ──────────────────────────────────────────────────────── */
function SlideIn({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <aside
      className={cn(
        "absolute inset-y-0 right-0 z-10 w-[320px] overflow-y-auto border-l border-border bg-surface transition-transform duration-200 ease-out motion-reduce:transition-none",
        open ? "translate-x-0" : "translate-x-full",
      )}
    >
      {children}
    </aside>
  );
}

/* ── Node config (Settings Row pattern) ──────────────────────────────────── */
function ConfigRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <div className="text-[12.5px] font-medium text-secondary">{label}</div>
        {description && <div className="mt-0.5 text-[11px] leading-snug text-muted">{description}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

const inputCls =
  "h-7 w-36 rounded-md border border-border bg-card px-2 text-right font-mono text-[12px] text-foreground outline-none focus:border-accent";

function NodeConfig({
  node,
  onChange,
  onDelete,
}: {
  node: Node;
  onChange: (patch: Record<string, unknown>) => void;
  onDelete: () => void;
}) {
  const d = node.data as Record<string, unknown>;
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 items-center justify-between border-b border-border px-4">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">
          {node.type} settings
        </span>
        <button
          type="button"
          onClick={onDelete}
          className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-muted transition-colors hover:bg-blocked/10 hover:text-blocked"
        >
          <Trash size={13} /> Delete
        </button>
      </div>
      <div className="divide-y divide-border">
        {node.type === "trigger" && (
          <>
            <ConfigRow label="Action type" description="The tool/action this flow governs (e.g. issue_refund).">
              <input
                className={inputCls}
                value={(d.actionType as string) ?? ""}
                placeholder="any"
                onChange={(e) => onChange({ actionType: e.target.value })}
              />
            </ConfigRow>
            <ConfigRow label="Agent scope" description="Limit to one agent_id. Leave blank for all agents.">
              <input
                className={inputCls}
                value={(d.agentId as string) ?? ""}
                placeholder="any"
                onChange={(e) => onChange({ agentId: e.target.value })}
              />
            </ConfigRow>
          </>
        )}
        {node.type === "condition" && (
          <>
            <ConfigRow label="Field" description="Numeric input inspected on the action.">
              <input
                className={inputCls}
                value={(d.field as string) ?? ""}
                placeholder="amount_usd"
                onChange={(e) => onChange({ field: e.target.value })}
              />
            </ConfigRow>
            <ConfigRow label="Operator">
              <select
                className={cn(inputCls, "w-20 text-center")}
                value={(d.operator as string) ?? ">="}
                onChange={(e) => onChange({ operator: e.target.value })}
              >
                {OPERATORS.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
            </ConfigRow>
            <ConfigRow label="Threshold">
              <input
                type="number"
                className={inputCls}
                value={Number.isFinite(d.value as number) ? (d.value as number) : 0}
                onChange={(e) => onChange({ value: Number(e.target.value) })}
              />
            </ConfigRow>
            <div className="px-4 py-3 text-[11px] leading-snug text-muted">
              Connect <span className="font-medium text-verified">match</span> when the condition holds,{" "}
              <span className="font-medium text-muted">no-match</span> otherwise. The no-match branch
              compiles with the operator inverted.
            </div>
          </>
        )}
        {node.type === "outcome" && (
          <ConfigRow label="Outcome" description="ALLOW/BLOCK/APPROVAL enforce; ALERT/LOG are observational.">
            <select
              className={cn(inputCls, "w-40 text-left")}
              value={(d.outcome as string) ?? "block"}
              onChange={(e) => onChange({ outcome: e.target.value })}
            >
              {(Object.keys(OUTCOME_META) as Outcome[]).map((o) => (
                <option key={o} value={o}>
                  {OUTCOME_META[o].label}
                </option>
              ))}
            </select>
          </ConfigRow>
        )}
      </div>
    </div>
  );
}

/* ── Edge detail (live event list) ───────────────────────────────────────── */
function EdgeDetail({
  edgeId,
  live,
  eventIds,
  events,
}: {
  edgeId: string;
  live: boolean;
  eventIds: string[];
  events: FlowEventLike[];
}) {
  const byId = new Map(events.map((e) => [e.id, e]));
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 items-center border-b border-border px-4">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">Edge</span>
      </div>
      {!live ? (
        <p className="px-4 py-4 text-[12px] text-muted">
          Turn on <span className="font-medium text-accent">Live</span> to see which recent events
          traversed this path.
        </p>
      ) : eventIds.length === 0 ? (
        <p className="px-4 py-4 text-[12px] text-muted">No recent events took this path.</p>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="px-4 py-2.5 text-[12px] text-secondary">
            {eventIds.length} event{eventIds.length === 1 ? "" : "s"} took this path
          </div>
          <ul className="divide-y divide-border">
            {eventIds.slice(0, 100).map((id) => {
              const ev = byId.get(id);
              return (
                <li key={id} className="px-4 py-2">
                  <div className="font-mono text-[11px] text-foreground">{ev?.action_type ?? id}</div>
                  <div className="font-mono text-[10.5px] text-muted">{ev?.agent_id}</div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ── Validation bar ──────────────────────────────────────────────────────── */
function ValidationBar({
  rules,
  errors,
  warnings,
  infos,
  compiled,
}: {
  rules: number;
  errors: { message: string }[];
  warnings: { message: string }[];
  infos: { message: string }[];
  compiled: { action_type: string; field: string; operator: string; threshold: number; mode: string; agent_id?: string | null; all?: unknown[] }[];
}) {
  const [open, setOpen] = useState<"none" | "issues" | "rules">("none");
  const issues = [...errors, ...warnings, ...infos];
  return (
    <div className="shrink-0 border-t border-border bg-surface">
      {open === "issues" && issues.length > 0 && (
        <ul className="max-h-40 overflow-y-auto border-b border-border px-4 py-2 text-[12px]">
          {errors.map((d, i) => (
            <li key={`e${i}`} className="flex items-start gap-2 py-0.5 text-blocked">
              <XCircle size={14} className="mt-0.5 shrink-0" /> {d.message}
            </li>
          ))}
          {warnings.map((d, i) => (
            <li key={`w${i}`} className="flex items-start gap-2 py-0.5 text-pending">
              <Warning size={14} className="mt-0.5 shrink-0" /> {d.message}
            </li>
          ))}
          {infos.map((d, i) => (
            <li key={`i${i}`} className="flex items-start gap-2 py-0.5 text-muted">
              <Info size={14} className="mt-0.5 shrink-0" /> {d.message}
            </li>
          ))}
        </ul>
      )}
      {open === "rules" && (
        <div className="max-h-40 overflow-y-auto border-b border-border px-4 py-2 font-mono text-[11.5px]">
          {compiled.length === 0 ? (
            <p className="text-muted">No enforceable rules yet — add a condition → block/approval path.</p>
          ) : (
            compiled.map((r, i) => (
              <div key={i} className="py-0.5 text-foreground">
                <span className="text-accent">{r.mode}</span> {r.action_type}
                {r.agent_id ? ` @${r.agent_id}` : ""} when {r.field} {r.operator} {r.threshold}
                {r.all && r.all.length > 0 ? ` (+${r.all.length} more)` : ""}
              </div>
            ))
          )}
        </div>
      )}
      <div className="flex h-9 items-center gap-3 px-3 text-[12px] text-muted">
        <button
          type="button"
          onClick={() => setOpen(open === "rules" ? "none" : "rules")}
          className="flex items-center gap-1.5 hover:text-foreground"
        >
          <span className="font-medium text-foreground tabular-nums">{rules}</span> enforceable rule
          {rules === 1 ? "" : "s"}
        </button>
        <span className="h-4 w-px bg-border" />
        <button
          type="button"
          onClick={() => setOpen(open === "issues" ? "none" : "issues")}
          className="flex items-center gap-2 hover:text-foreground"
        >
          {errors.length > 0 && (
            <span className="flex items-center gap-1 text-blocked">
              <XCircle size={13} weight="fill" /> {errors.length}
            </span>
          )}
          {warnings.length > 0 && (
            <span className="flex items-center gap-1 text-pending">
              <Warning size={13} weight="fill" /> {warnings.length}
            </span>
          )}
          {errors.length === 0 && warnings.length === 0 && (
            <span className="flex items-center gap-1 text-verified">
              <CheckCircle size={13} weight="fill" /> valid
            </span>
          )}
        </button>
        <span className="ml-auto font-mono text-[11px] text-faint">
          enforced via the live policy engine
        </span>
      </div>
    </div>
  );
}

export default function FlowCanvas(props: { flow: StoredFlow; accountId: string; onChanged: () => void }) {
  return (
    <ReactFlowProvider>
      <Editor {...props} />
    </ReactFlowProvider>
  );
}

export { Plus };
