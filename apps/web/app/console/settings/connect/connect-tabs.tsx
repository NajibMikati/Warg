"use client";

/*
 * CONNECT, three doors, one evidence chain (Level-3 in-page tabs):
 *
 *   Gateway, swap your LLM base URL; warg gates what the model asks for.
 *   MCP, put warg in front of any MCP server; warg gates the action
 *              where it executes.
 *   SDK, wrap your own code; warg gates deep in-process actions.
 *
 * Each tab body is a numbered stepper (the Resend onboarding pattern): a
 * vertical spine of steps, each with a title and a copyable value or snippet.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Warning, X, Plus, CaretUpDown, MagnifyingGlass, Check } from "@phosphor-icons/react";
import { Sheet, SheetContent, SheetTitle, SheetClose } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PageHeader,
  StateRow,
  StatusChip,
  QuietButton,
  CodeBlock,
  Switch,
  SegmentedControl,
  PrimaryButton,
  StepFlow,
  FlowStep,
} from "../ui";
import { CopyField } from "../copy";
import { useQuickstartKey } from "../use-quickstart-key";
import {
  ProviderKeyField,
  WaitingIndicator,
  WorkspaceKeyReference,
  snippetFor,
  PROVIDERS,
  CLIENTS,
  CLIENT_BY_ID,
  type ProviderId,
  type ClientId,
} from "./connect-quickstart";
import { FrameworkMark } from "@/components/marketing/brand-marks";
import { cn } from "@/lib/utils";

export type Door = "gateway" | "mcp" | "sdk";

/*
 * CONNECT is an ACTIVATION JOURNEY, not a settings form, a focused, centered,
 * single column (Stripe/Clerk onboarding). The path selector drives a live step
 * flow: each step checks off as its signal arrives, and the final step polls for
 * the first governed request, then settles into a green "received" state.
 */
export function ConnectTabs({
  origin,
  account,
  initialDoor = "gateway",
  embedded = false,
}: {
  origin: string;
  account: string;
  initialDoor?: Door;
  /* When embedded (inside the Connectors page hero), drop the standalone page
   * header + centered narrow column; the parent owns the layout. */
  embedded?: boolean;
}) {
  const [door, setDoor] = useState<Door>(initialDoor);
  const body = (
    <>
      {!embedded && (
        <PageHeader
          title="Connect agents"
          description="Inbound, route an agent through warg so every action it takes is gated, recorded, and reversible. Pick the door that matches how your agent runs."
        />
      )}
      <div className={embedded ? "flex justify-center" : "mt-6 flex justify-center"}>
        <SegmentedControl
          ariaLabel="Connection path"
          value={door}
          onChange={setDoor}
          options={[
            { id: "gateway", label: "Gateway" },
            { id: "mcp", label: "MCP" },
            { id: "sdk", label: "SDK" },
          ]}
        />
      </div>

      <div className="mt-8">
        {door === "gateway" && <GatewayTab origin={origin} account={account} />}
        {door === "mcp" && <McpTab origin={origin} account={account} />}
        {door === "sdk" && <SdkTab origin={origin} account={account} />}
      </div>
    </>
  );
  if (embedded) return body;
  return <div className="mx-auto w-full max-w-[720px] px-8 py-10">{body}</div>;
}

function CaptionedField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] text-faint">{label}</span>
      <CopyField value={value} />
    </div>
  );
}

/* ── Provider × Client controls ────────────────────────────────────────────
 * Two independent axes, not one merged list:
 *   • Provider (OpenAI / Anthropic), the only real providers warg speaks to.
 *     A segmented toggle (exactly two). Sets the base URL + which key warg uses.
 *   • Client (Direct SDK / LangChain / …), how you call it. A searchable list
 *     that scales; it only reshapes the snippet.
 * The snippet is generated from the pair, so framework + Anthropic is correct
 * (a single merged list always assumed OpenAI). */
function ProviderToggle({
  value,
  onChange,
}: {
  value: ProviderId;
  onChange: (id: ProviderId) => void;
}) {
  return (
    <SegmentedControl
      ariaLabel="Provider"
      value={value}
      onChange={onChange}
      options={PROVIDERS.map((p) => ({
        id: p.id,
        label: p.name,
        icon: <FrameworkMark id={p.id} size={15} />,
      }))}
    />
  );
}

function ClientPicker({
  value,
  onChange,
}: {
  value: ClientId;
  onChange: (id: ClientId) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const chosen = CLIENT_BY_ID[value];

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const q = query.trim().toLowerCase();
  const items = CLIENTS.filter((c) => c.name.toLowerCase().includes(q));

  return (
    <div ref={ref} className="relative w-full max-w-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="ui-tap flex h-9 w-full items-center gap-2 rounded-control border border-border bg-card px-2.5 text-[13px] outline-none [@media(hover:hover)and(pointer:fine)]:hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        {chosen.brand && <FrameworkMark id={chosen.brand} size={15} />}
        <span className="font-medium text-foreground">{chosen.name}</span>
        <CaretUpDown size={14} className="ml-auto shrink-0 text-faint" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 z-20 mt-1.5 overflow-hidden rounded-surface border border-border-strong bg-card">
          <div className="flex items-center gap-2 border-b border-border px-2.5">
            <MagnifyingGlass size={14} className="shrink-0 text-faint" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search frameworks…"
              aria-label="Search clients"
              className="h-9 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-faint"
            />
          </div>
          <div className="max-h-64 overflow-y-auto p-1">
            {items.length === 0 ? (
              <div className="px-2.5 py-6 text-center text-[13px] text-muted">No matches</div>
            ) : (
              items.map((it) => {
                const sel = it.id === value;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => {
                      onChange(it.id);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={cn(
                      "ui-tap flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-[13px] outline-none",
                      sel
                        ? "bg-accent/[0.08] text-foreground"
                        : "text-secondary [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.04] [@media(hover:hover)and(pointer:fine)]:hover:text-foreground",
                    )}
                  >
                    {it.brand ? (
                      <FrameworkMark id={it.brand} size={15} />
                    ) : (
                      <span className="grid h-[15px] w-[15px] place-items-center font-mono text-[11px] text-faint">
                        {"</>"}
                      </span>
                    )}
                    <span className="flex-1 text-left">{it.name}</span>
                    {sel && <Check size={14} weight="bold" className="shrink-0 text-accent" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ════════════════════════════ Gateway tab ═════════════════════════════════ */

function GatewayTab({ origin, account }: { origin: string; account: string }) {
  const { rawKey, prefix, loading } = useQuickstartKey(account);
  const keyValue = rawKey ?? (prefix ? `${prefix}…` : "warg_sk_…");
  const openaiBase = `${origin}/api/gateway/v1`;
  const anthropicBase = `${origin}/api/gateway`;
  const [provider, setProvider] = useState<ProviderId>("openai");
  const [client, setClient] = useState<ClientId>("direct");
  const [keySaved, setKeySaved] = useState(false);
  const [received, setReceived] = useState(false);
  const onReceived = useCallback(() => setReceived(true), []);

  const chosenClient = CLIENT_BY_ID[client];
  const providerName = provider === "openai" ? "OpenAI" : "Anthropic";

  return (
    <StepFlow>
      <FlowStep
        done
        title="Choose provider and how you call it"
        description="The provider sets the base URL and which key warg uses upstream; your client just changes the code shape. Everything is a base-URL swap, no rewrites."
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] text-faint">Provider</span>
            <ProviderToggle value={provider} onChange={setProvider} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] text-faint">How you call it</span>
            <ClientPicker value={client} onChange={setClient} />
          </div>
        </div>
      </FlowStep>
      <FlowStep
        done={keySaved}
        title="Add your keys"
        description="Your warg key (yours to use) authenticates the request. Your provider key is something you give warg, stored encrypted so it can call the model upstream for you."
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] text-faint">Workspace key</span>
            <WorkspaceKeyReference rawKey={rawKey} prefix={prefix} loading={loading} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] text-faint">Provider key</span>
            <ProviderKeyField account={account} provider={provider} onSavedChange={setKeySaved} />
          </div>
        </div>
      </FlowStep>
      <FlowStep
        done={received}
        title="Send your first request"
        description={`Drop-in setup for ${chosenClient.name} on ${providerName}, the base URL is the only change. Your real key is filled in below.`}
        last
      >
        <div className="flex flex-col gap-2.5">
          <CodeBlock
            label={chosenClient.lang}
            code={snippetFor(provider, client, { openaiBase, anthropicBase, keyValue })}
            highlight={rawKey ?? undefined}
          />
          <WaitingIndicator account={account} match={matchGateway} onReceived={onReceived} />
        </div>
      </FlowStep>
    </StepFlow>
  );
}

const matchGateway = (e: { metadata?: { gateway?: string } | null }) => Boolean(e.metadata?.gateway);

/* ════════════════════════════ MCP tab ═════════════════════════════════════ */

interface McpServer {
  id: string;
  slug: string;
  name: string;
  upstream_url: string;
  auth_hint: string | null;
  default_agent_id: string | null;
  record_full_traffic: boolean;
  hold_window_seconds: number;
  enabled: boolean;
}

function McpTab({ origin, account }: { origin: string; account: string }) {
  const [servers, setServers] = useState<McpServer[] | null>(null);
  const [editing, setEditing] = useState<McpServer | null | "new">(null);
  const [received, setReceived] = useState(false);
  const onReceived = useCallback(() => setReceived(true), []);
  const { rawKey, prefix } = useQuickstartKey(account);
  const keyValue = rawKey ?? (prefix ? `${prefix}…` : "warg_sk_…");

  const load = useCallback(() => {
    fetch(`/api/mcp-servers?account_id=${account}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setServers(d.servers ?? []))
      .catch(() => setServers([]));
  }, [account]);
  useEffect(load, [load]);

  const first = servers && servers.length > 0 ? servers[0]! : null;
  const slug = first?.slug ?? "your-server";
  const hasServer = (servers?.length ?? 0) > 0;

  const claude = `{
  "mcpServers": {
    "${slug}": {
      "url": "${origin}/api/mcp/${slug}",
      "headers": {
        "Authorization": "Bearer ${keyValue}",
        "x-warg-agent-id": "my-agent"
      }
    }
  }
}`;

  return (
    <>
      <StepFlow>
        <FlowStep
          done={hasServer}
          title="Register a server"
          description="Point warg at a streamable HTTP MCP server. Every tools/call is policy-checked, recorded, and reversible."
        >
          <div className="flex flex-col gap-2.5">
            {servers === null ? (
              <div className="overflow-hidden rounded-surface border border-border bg-card">
                <div className="flex h-11 items-center gap-3 px-3.5">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="ml-auto h-[22px] w-16 rounded-full" />
                </div>
              </div>
            ) : servers.length > 0 ? (
              <div className="overflow-hidden rounded-surface border border-border bg-card">
                <div className="divide-y divide-border">
                  {servers.map((s) => (
                    <StateRow
                      key={s.id}
                      name={s.slug}
                      meta={`${hostOf(s.upstream_url)}${s.auth_hint ? ` · auth …${s.auth_hint}` : ""}`}
                      trailing={
                        <>
                          <StatusChip tone={s.enabled ? "verified" : "neutral"}>
                            {s.enabled ? "Enabled" : "Disabled"}
                          </StatusChip>
                          <QuietButton onClick={() => setEditing(s)}>Configure</QuietButton>
                        </>
                      }
                    />
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-muted">
                No server registered yet. Add one and warg starts gating its tool calls.
              </p>
            )}
            <button
              type="button"
              onClick={() => setEditing("new")}
              className="ui-press inline-flex h-8 w-fit items-center gap-1.5 rounded-control border border-border-strong bg-card px-3 text-[13px] font-medium text-foreground outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <Plus size={13} weight="bold" /> Add server
            </button>
          </div>
        </FlowStep>
        <FlowStep
          done={hasServer || received}
          title="Point your client"
          description="Drop the warg endpoint into your MCP client config with your workspace key."
        >
          <CodeBlock label="claude_desktop_config.json" code={claude} highlight={rawKey ?? undefined} />
        </FlowStep>
        <FlowStep
          done={received}
          title="Call a tool"
          description="Any tools/call your client makes now flows through warg: gated, recorded, reversible."
          last
        >
          <div className="flex flex-col gap-2.5">
            <CopyField value={`${origin}/api/mcp/${slug}`} />
            <WaitingIndicator
              account={account}
              idleLabel="Listening for your first tool call…"
              liveLabel="First tool call received"
              onReceived={onReceived}
            />
          </div>
        </FlowStep>
      </StepFlow>

      {editing !== null && (
        <ServerDrawer
          existing={editing === "new" ? null : editing}
          account={account}
          onClose={() => setEditing(null)}
          onChanged={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/* ── Add / configure drawer (same 480px Sheet as the rule builder) ─────────*/

function ServerDrawer({
  existing,
  account,
  onClose,
  onChanged,
}: {
  existing: McpServer | null;
  account: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [name, setName] = useState(existing?.name ?? "");
  const [slug, setSlug] = useState(existing?.slug ?? "");
  const [upstream, setUpstream] = useState(existing?.upstream_url ?? "");
  const [auth, setAuth] = useState("");
  const [agentId, setAgentId] = useState(existing?.default_agent_id ?? "");
  const [fullTraffic, setFullTraffic] = useState(existing?.record_full_traffic ?? false);
  const [holdSeconds, setHoldSeconds] = useState(existing?.hold_window_seconds ?? 50);
  const [enabled, setEnabled] = useState(existing?.enabled ?? true);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const deriveSlug = (n: string) =>
    n.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63);

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/mcp-servers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          account_id: account,
          slug: slug || deriveSlug(name),
          name: name.trim(),
          upstream_url: upstream.trim(),
          ...(auth.trim() ? { auth: auth.trim() } : {}),
          default_agent_id: agentId.trim() || null,
          record_full_traffic: fullTraffic,
          hold_window_seconds: holdSeconds,
          enabled,
        }),
      });
      const d = await r.json();
      if (!r.ok) setErr(d.message ?? "Could not save the server.");
      else onChanged();
    } catch {
      setErr("Could not save the server.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    setRemoving(true);
    setErr(null);
    try {
      const r = await fetch(`/api/mcp-servers/${existing.id}?account_id=${account}`, {
        method: "DELETE",
      });
      if (!r.ok) setErr("Could not remove the server.");
      else onChanged();
    } catch {
      setErr("Could not remove the server.");
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
          <SheetTitle asChild>
            <h2 className="text-[14px] font-medium text-foreground">
              {existing ? `Configure ${existing.name}` : "Add MCP server"}
            </h2>
          </SheetTitle>
          <SheetClose
            aria-label="Close"
            className="ui-tap grid h-7 w-7 shrink-0 place-items-center rounded-control text-muted outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/5 [@media(hover:hover)and(pointer:fine)]:hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <X size={16} />
          </SheetClose>
        </header>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          <Field label="Name">
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!existing && !slug) setSlug(deriveSlug(e.target.value));
              }}
              placeholder="Filesystem"
              className={inputCls}
            />
          </Field>
          <Field label="Slug" hint="URL-safe; becomes /api/mcp/<slug>.">
            <input
              value={slug}
              onChange={(e) => setSlug(deriveSlug(e.target.value))}
              placeholder="filesystem"
              disabled={Boolean(existing)}
              className={cn(inputCls, "font-mono", existing && "opacity-60")}
            />
          </Field>
          <Field label="Upstream URL" hint="The MCP server's streamable HTTP endpoint.">
            <input
              value={upstream}
              onChange={(e) => setUpstream(e.target.value)}
              placeholder="https://mcp.example.com/mcp"
              className={cn(inputCls, "font-mono")}
            />
          </Field>
          <Field
            label="Upstream auth (optional)"
            hint={
              existing?.auth_hint
                ? `Stored …${existing.auth_hint}. Paste to replace; leave blank to keep. Encrypted at rest, never shown again.`
                : "Bearer token, or a JSON header map. Encrypted at rest (AES-256-GCM), never shown again."
            }
          >
            <input
              type="password"
              value={auth}
              onChange={(e) => setAuth(e.target.value)}
              placeholder={existing?.auth_hint ? `…${existing.auth_hint}` : "token or {\"x-api-key\":\"…\"}"}
              className={cn(inputCls, "font-mono")}
            />
          </Field>
          <Field label="Default agent id (optional)" hint="Used when no x-warg-agent-id header arrives.">
            <input
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              placeholder="mcp-client"
              className={cn(inputCls, "font-mono")}
            />
          </Field>
          <Field
            label="Hold window (seconds)"
            hint="How long a held tools/call stays open waiting for approval before returning the retry contract. 5 to 50; the platform caps held requests at 50 seconds."
          >
            <input
              type="number"
              min={5}
              max={50}
              value={holdSeconds}
              onChange={(e) => setHoldSeconds(Math.max(5, Math.min(50, Number(e.target.value) || 50)))}
              className={cn(inputCls, "w-28 font-mono tabular-nums")}
            />
          </Field>
          <label className="flex items-center justify-between gap-4">
            <span className="text-[13px] font-medium text-secondary">Record full traffic</span>
            <Switch
              checked={fullTraffic}
              onChange={() => setFullTraffic((v) => !v)}
              label="Record protocol traffic"
            />
          </label>
          <p className="-mt-2 text-[11px] text-faint">
            Off by default: evidence is actions, not plumbing. On records initialize and
            tools/list as low-noise mcp_protocol events.
          </p>
          {existing && (
            <label className="flex items-center justify-between gap-4">
              <span className="text-[13px] font-medium text-secondary">Enabled</span>
              <Switch checked={enabled} onChange={() => setEnabled((v) => !v)} label="Server enabled" />
            </label>
          )}

          {err && (
            <p className="flex items-start gap-1.5 text-[13px] text-tampered">
              <Warning size={13} weight="fill" className="mt-px shrink-0" /> {err}
            </p>
          )}
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-5 py-3.5">
          {existing ? (
            <button
              type="button"
              onClick={() => void remove()}
              disabled={removing || busy}
              className="ui-tap inline-flex h-8 items-center rounded-control px-2.5 text-[13px] text-tampered outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-tampered/10 focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
            >
              {removing ? "Removing…" : "Remove"}
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="ui-tap inline-flex h-8 items-center rounded-control border border-border bg-card px-3.5 text-[13px] text-muted outline-none [@media(hover:hover)and(pointer:fine)]:hover:border-border-strong [@media(hover:hover)and(pointer:fine)]:hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
            >
              Cancel
            </button>
            <PrimaryButton
              onClick={() => void save()}
              disabled={busy || !name.trim() || !/^https?:\/\//.test(upstream.trim())}
            >
              {busy ? "Saving…" : "Save"}
            </PrimaryButton>
          </div>
        </footer>
      </SheetContent>
    </Sheet>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[13px] font-medium text-foreground">{label}</label>
      {children}
      {hint && <p className="text-[11px] leading-relaxed text-faint">{hint}</p>}
    </div>
  );
}

const inputCls =
  "ui-tap h-9 w-full rounded-control border border-border bg-inset px-2.5 text-[13px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-accent/25";

/* ════════════════════════════ SDK tab ═════════════════════════════════════ */

function SdkTab({ origin, account }: { origin: string; account: string }) {
  const { rawKey, prefix, loading } = useQuickstartKey(account);
  const [received, setReceived] = useState(false);
  const onReceived = useCallback(() => setReceived(true), []);
  const keyValue = rawKey ?? (prefix ? `${prefix}…` : "warg_sk_…");
  const snippet = `import { track } from "@accountability/core";

const t = track(myAgent, {
  agentId: "support-bot",
  sessionId: "sess-001",
  authority: "user:nadia",
  endpoint: "${origin}/api/events",
  apiKey: "${keyValue}",
});

const issueRefund = t.wrap(refund, {
  tool_name: "issue_refund",
  awaitApproval: true,   // retry once when a human approves
});`;

  return (
    <StepFlow>
      <FlowStep done={received} title="Install" description="Add the SDK to your agent project.">
        <CodeBlock label="terminal" code="npm i @accountability/core" />
      </FlowStep>
      <FlowStep
        done={received}
        title="Wrap your tools"
        description={
          loading
            ? "Provisioning your workspace key…"
            : "Pre-filled with your real workspace key. Deepest capture, same evidence chain."
        }
        last
      >
        <div className="flex flex-col gap-3">
          <CaptionedField label="Ingest endpoint" value={`${origin}/api/events`} />
          <CodeBlock label="agent.ts" code={snippet} highlight={rawKey ?? undefined} />
          <WaitingIndicator
            account={account}
            idleLabel="Listening for your first action…"
            liveLabel="First action received"
            onReceived={onReceived}
          />
          <a
            href="/docs/sdk"
            className="inline-flex w-fit items-center gap-1 text-[13px] text-accent underline-offset-2 hover:underline"
          >
            SDK quickstart <ArrowRight size={12} />
          </a>
        </div>
      </FlowStep>
    </StepFlow>
  );
}
