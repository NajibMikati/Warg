"use client";

/*
 * CONNECT — three doors, one evidence chain (Level-3 in-page tabs):
 *
 *   Gateway  — swap your LLM base URL; warg gates what the model asks for.
 *   MCP      — put warg in front of any MCP server; warg gates the action
 *              where it executes.
 *   SDK      — wrap your own code; warg gates deep in-process actions.
 *
 * Tab grammar follows the Events page segmented control. The Gateway tab is
 * the existing quickstart unchanged; MCP registers streamable HTTP servers
 * behind /api/mcp/<slug>; SDK shows the track() snippet.
 */

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Warning, X, Plus } from "@phosphor-icons/react";
import { Sheet, SheetContent, SheetTitle, SheetClose } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Section, Row, Divider, Switch } from "../ui";
import { CopyField } from "../copy";
import { useQuickstartKey } from "../use-quickstart-key";
import { ConnectQuickstart } from "./connect-quickstart";
import { cn } from "@/lib/utils";

type Door = "gateway" | "mcp" | "sdk";

export function ConnectTabs({ origin, account }: { origin: string; account: string }) {
  const [door, setDoor] = useState<Door>("gateway");
  const opts: [Door, string][] = [
    ["gateway", "Gateway"],
    ["mcp", "MCP"],
    ["sdk", "SDK"],
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex h-[26px] w-fit items-center rounded-md border border-border bg-card p-0.5">
        {opts.map(([v, label]) => (
          <button
            key={v}
            type="button"
            onClick={() => setDoor(v)}
            className={cn(
              "h-full rounded-[4px] px-2.5 text-[12px] outline-none transition-colors duration-150",
              door === v
                ? "bg-accent/[0.1] font-medium text-accent"
                : "text-muted [@media(hover:hover)and(pointer:fine)]:hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {door === "gateway" && <ConnectQuickstart origin={origin} account={account} />}
      {door === "mcp" && <McpTab origin={origin} account={account} />}
      {door === "sdk" && <SdkTab origin={origin} account={account} />}
    </div>
  );
}

/* ════════════════════════════ MCP tab ════════════════════════════════════ */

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
  const { rawKey, prefix } = useQuickstartKey(account);
  const keyValue = rawKey ?? (prefix ? `${prefix}…` : "warg_sk_…");

  const load = useCallback(() => {
    fetch(`/api/mcp-servers?account_id=${account}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setServers(d.servers ?? []))
      .catch(() => setServers([]));
  }, [account]);
  useEffect(load, [load]);

  return (
    <>
      <Section
        title="MCP servers"
        description="Register a streamable HTTP MCP server and point your client at warg instead. Every tools/call is policy-checked before it executes, recorded as hash-chained evidence, and reversible through the executor layer."
      >
        {servers === null ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-2/3" />
          </div>
        ) : servers.length === 0 ? (
          <p className="text-[12.5px] text-muted">
            No servers registered yet. Add one and warg becomes its front door: same policies,
            same evidence chain, same console.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {servers.map((s, i) => (
              <div key={s.id} className="flex flex-col gap-3">
                {i > 0 && <Divider />}
                <ServerRow
                  server={s}
                  endpoint={`${origin}/api/mcp/${s.slug}`}
                  onConfigure={() => setEditing(s)}
                />
              </div>
            ))}
          </div>
        )}
        <Divider />
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="inline-flex h-8 w-fit items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <Plus size={13} weight="bold" /> Add server
        </button>
      </Section>

      {servers && servers.length > 0 && (
        <Section
          title="Client configuration"
          description="Point any MCP client (Claude Desktop, Cursor, custom) at the warg endpoint with your workspace key."
        >
          <ClientConfig
            origin={origin}
            slug={servers[0]!.slug}
            keyValue={keyValue}
          />
        </Section>
      )}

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

function ServerRow({
  server,
  endpoint,
  onConfigure,
}: {
  server: McpServer;
  endpoint: string;
  onConfigure: () => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="text-[13px] font-medium text-foreground">{server.name}</span>
          <code className="font-mono text-[11px] text-faint">{server.slug}</code>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
              server.enabled ? "bg-verified/10 text-verified" : "bg-pending/10 text-pending",
            )}
          >
            <span className="h-1 w-1 rounded-full bg-current" />
            {server.enabled ? "Enabled" : "Disabled"}
          </span>
        </div>
        <button
          type="button"
          onClick={onConfigure}
          className="inline-flex h-8 shrink-0 items-center rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          Configure
        </button>
      </div>
      <p className="truncate font-mono text-[11px] text-muted">
        upstream {hostOf(server.upstream_url)}
        {server.auth_hint ? ` · auth …${server.auth_hint}` : ""}
        {server.record_full_traffic ? " · full traffic" : ""}
      </p>
      <CopyField value={endpoint} />
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/* ── Client config snippets ────────────────────────────────────────────────*/

function ClientConfig({
  origin,
  slug,
  keyValue,
}: {
  origin: string;
  slug: string;
  keyValue: string;
}) {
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
  const generic = `POST ${origin}/api/mcp/${slug}
Authorization: Bearer ${keyValue}
x-warg-agent-id: my-agent
Content-Type: application/json
Accept: application/json, text/event-stream

(JSON-RPC 2.0 messages; MCP streamable HTTP)`;
  return (
    <div className="flex flex-col gap-3">
      <span className="text-[12px] font-medium text-foreground">claude_desktop_config.json</span>
      <CodeBlock code={claude} />
      <span className="text-[12px] font-medium text-foreground">Any streamable HTTP client</span>
      <CodeBlock code={generic} />
      <p className="text-[12px] text-muted">
        Local stdio servers: wrap them with{" "}
        <code className="font-mono text-foreground">npx @accountability/mcp</code> instead. Same
        intercept lifecycle, same chain.
      </p>
    </div>
  );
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
            <h2 className="text-[14px] font-semibold text-foreground">
              {existing ? `Configure ${existing.name}` : "Add MCP server"}
            </h2>
          </SheetTitle>
          <SheetClose
            aria-label="Close"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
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
          <Row label="Record full traffic">
            <Switch
              checked={fullTraffic}
              onChange={() => setFullTraffic((v) => !v)}
              label="Record protocol traffic"
            />
          </Row>
          <p className="-mt-2 text-[11.5px] text-faint">
            Off by default: evidence is actions, not plumbing. On records initialize and
            tools/list as low-noise mcp_protocol events.
          </p>
          {existing && (
            <Row label="Enabled">
              <Switch checked={enabled} onChange={() => setEnabled((v) => !v)} label="Server enabled" />
            </Row>
          )}

          {err && (
            <p className="flex items-start gap-1.5 text-[12px] text-tampered">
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
              className="inline-flex h-8 items-center rounded-md px-2.5 text-[12.5px] text-tampered outline-none transition-colors duration-150 hover:bg-tampered/10 disabled:opacity-50"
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
              className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3.5 text-[12.5px] text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={busy || !name.trim() || !/^https?:\/\//.test(upstream.trim())}
              className="inline-flex h-8 items-center rounded-md bg-accent px-3.5 text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-60"
            >
              {busy ? "Saving…" : "Save"}
            </button>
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
      <label className="text-[12px] font-medium text-foreground">{label}</label>
      {children}
      {hint && <p className="text-[11.5px] leading-relaxed text-faint">{hint}</p>}
    </div>
  );
}

const inputCls =
  "h-9 w-full rounded-md border border-border bg-inset px-2.5 text-[12.5px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30";

/* ════════════════════════════ SDK tab ════════════════════════════════════ */

function SdkTab({ origin, account }: { origin: string; account: string }) {
  const { rawKey, prefix, loading } = useQuickstartKey(account);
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
    <Section
      title="SDK"
      description="Wrap custom tools or code (DB writes, shell, internal actions) so warg captures and intercepts them in process. Deepest capture, same evidence chain."
    >
      <Row label="Ingest endpoint">
        <CopyField value={`${origin}/api/events`} />
      </Row>
      <Divider />
      <p className="text-[12px] text-muted">
        {loading
          ? "Provisioning your workspace key…"
          : "Pre-filled with your real workspace key. One key serves any number of agents."}
      </p>
      <CodeBlock code={snippet} />
      <a
        href="/docs/sdk"
        className="inline-flex w-fit items-center gap-1 text-[12px] text-accent underline-offset-2 hover:underline"
      >
        SDK quickstart →
      </a>
    </Section>
  );
}

/* ── Code block with copy ──────────────────────────────────────────────────*/

function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative overflow-hidden rounded-md border border-border bg-background">
      <pre className="overflow-x-auto p-3 pr-12 font-mono text-[11.5px] leading-relaxed text-foreground">
        {code}
      </pre>
      <button
        type="button"
        aria-label="Copy"
        onClick={() => {
          navigator.clipboard?.writeText(code).then(
            () => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            },
            () => {},
          );
        }}
        className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded text-faint outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        {copied ? <Check size={13} weight="bold" className="text-verified" /> : <Copy size={13} />}
      </button>
    </div>
  );
}
