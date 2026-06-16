"use client";

/*
 * CONNECTORS — outbound: how warg acts on the world when you undo, plus where
 * it asks humans for approval. A catalog of ConnectorCards grouped by category;
 * functional ones (Stripe, Slack, Compensation webhook, your runtime/SDK) open
 * the existing 480px configuration Sheet, the rest are roadmap placeholders.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowSquareOut,
  CircleNotch,
  Code,
  Lightning,
  SlackLogo,
  Warning,
  X,
} from "@phosphor-icons/react";
import { SiStripe } from "@icons-pack/react-simple-icons";
import { Sheet, SheetContent, SheetTitle, SheetClose } from "@/components/ui/sheet";
import {
  PageHeader,
  ScaffoldContainer,
  ScaffoldSection,
  Row,
  Switch,
  StateRow,
  StatusDot,
  StatusChip,
  CodeBlock,
} from "../ui";
import { CopyField } from "../copy";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

/* ── Types mirrored from the API ─────────────────────────────────────────── */

interface Runtime {
  agent_id: string;
  action_types: string[];
  last_seen: string;
}
interface Endpoint {
  id: string;
  url: string;
  secret_hint: string;
  enabled: boolean;
}
interface Connector {
  id: string;
  provider: string;
  key_hint: string;
}

const SDK_SNIPPET = `const t = track(agent, { agentId, sessionId, authority, apiKey });
t.registerCompensation("charge", async (ctx) => {
  return await rechargeCustomer(ctx.compensation.inputs); // your inverse
});`;

type DrawerKind = "slack" | "stripe" | "webhook" | "runtime";

export default function ConnectorsPage() {
  const [connectors, setConnectors] = useState<Connector[] | null>(null);
  const [endpoint, setEndpoint] = useState<Endpoint | null | undefined>(undefined);
  const [runtimes, setRuntimes] = useState<Runtime[] | null>(null);
  const [drawer, setDrawer] = useState<DrawerKind | null>(null);

  const loadConnectors = useCallback(() => {
    fetch(`/api/connectors?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setConnectors(d.connectors ?? []))
      .catch(() => setConnectors([]));
  }, []);
  const loadEndpoint = useCallback(() => {
    fetch(`/api/compensation-endpoints?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setEndpoint(d.endpoint ?? null))
      .catch(() => setEndpoint(null));
  }, []);

  useEffect(() => {
    loadConnectors();
    loadEndpoint();
  }, [loadConnectors, loadEndpoint]);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/compensations/runtimes?account_id=${ACCOUNT}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => alive && setRuntimes(d.runtimes ?? []))
        .catch(() => alive && setRuntimes([]));
    load();
    const t = setInterval(load, 10_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const slack = connectors?.find((c) => c.provider === "slack") ?? null;
  const stripe = connectors?.find((c) => c.provider === "stripe") ?? null;
  const runtimeConnected = (runtimes?.length ?? 0) > 0;
  const close = () => setDrawer(null);

  return (
    <ScaffoldContainer>
      <PageHeader
        title="Connectors"
        description="Outbound. How warg acts on the world when you undo, and where it asks a human to approve."
      />
      <ScaffoldSection
        title="Connectors"
        description="Outbound integrations warg uses to execute compensations and request approvals. Functional connectors wire to a configuration drawer; the rest are on the roadmap."
      >
        <div className="flex flex-col gap-7">
          <ConnectorGroup label="Payments">
            <ConnectorCard
              icon={SiStripe}
              name="Stripe"
              description="Refund charges, cancel subscriptions, debit balances with a restricted key."
              status={stripe ? "connected" : "available"}
              onAction={() => setDrawer("stripe")}
            />
            <ConnectorCard name="Shopify" description="Refund orders and cancel fulfillments." status="soon" />
          </ConnectorGroup>

          <ConnectorGroup label="Communication">
            <ConnectorCard
              icon={SlackLogo}
              name="Slack"
              description="Post approval cards to a channel; one click decides a held action."
              status={slack ? "connected" : "available"}
              onAction={() => setDrawer("slack")}
            />
            <ConnectorCard name="Twilio" description="Send SMS notifications for held actions." status="soon" />
            <ConnectorCard name="SendGrid" description="Email approvers when an action is held." status="soon" />
            <ConnectorCard name="Zendesk" description="Open and resolve tickets on compensation." status="soon" />
          </ConnectorGroup>

          <ConnectorGroup label="Developer">
            <ConnectorCard
              icon={Code}
              name="Your runtime (SDK)"
              description="In-process compensation handlers registered from your agent code. Matched first."
              status={runtimeConnected ? "connected" : "available"}
              onAction={() => setDrawer("runtime")}
            />
            <ConnectorCard
              icon={Lightning}
              name="Compensation webhook"
              description="A signed POST of the compensation context to your endpoint. Matched second."
              status={endpoint ? "connected" : "available"}
              onAction={() => setDrawer("webhook")}
            />
            <ConnectorCard name="GitHub" description="Revert commits and close pull requests." status="soon" />
            <ConnectorCard name="AWS" description="Roll back infrastructure changes." status="soon" />
          </ConnectorGroup>

          <ConnectorGroup label="Data">
            <ConnectorCard name="Postgres" description="Run compensating SQL transactions." status="soon" />
            <ConnectorCard name="Notion" description="Archive or restore pages on undo." status="soon" />
            <ConnectorCard name="Google Sheets" description="Revert row and cell edits." status="soon" />
          </ConnectorGroup>

          <ConnectorGroup label="CRM">
            <ConnectorCard name="HubSpot" description="Reverse contact and deal updates." status="soon" />
            <ConnectorCard name="Salesforce" description="Roll back records and opportunities." status="soon" />
            <ConnectorCard name="Linear" description="Reopen or cancel issues on undo." status="soon" />
          </ConnectorGroup>
        </div>
      </ScaffoldSection>

      {drawer === "stripe" && (
        <StripeDrawer
          existing={stripe}
          onClose={close}
          onChanged={() => {
            close();
            loadConnectors();
          }}
        />
      )}
      {drawer === "slack" && (
        <SlackDrawer
          existing={slack}
          onClose={close}
          onChanged={() => {
            close();
            loadConnectors();
          }}
        />
      )}
      {drawer === "webhook" && (
        <WebhookDrawer
          existing={endpoint ?? null}
          onClose={close}
          onChanged={() => {
            close();
            loadEndpoint();
          }}
        />
      )}
      {drawer === "runtime" && <RuntimeDrawer runtimes={runtimes ?? []} onClose={close} />}
    </ScaffoldContainer>
  );
}

/* ── Catalog primitives ──────────────────────────────────────────────────── */

type ConnectorStatus = "connected" | "available" | "soon";
// Loose enough to accept both phosphor and simple-icons component types.
type IconCmp = React.ComponentType<{ size?: number; className?: string }> | typeof SiStripe | typeof Code;

/* A 16px mark; any absent icon falls back to a neutral lettered tile. */
function Mark({ icon: Icon, name }: { icon?: IconCmp; name: string }) {
  return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-border bg-background">
      {Icon ? (
        <Icon size={16} className="text-foreground" />
      ) : (
        <span className="font-mono text-[11px] font-medium text-secondary">
          {name.charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
}

function ConnectorGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2.5 font-mono text-[11px] uppercase tracking-wider text-faint">{label}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </div>
  );
}

function ConnectorCard({
  icon,
  name,
  description,
  status,
  onAction,
}: {
  icon?: IconCmp;
  name: string;
  description: string;
  status: ConnectorStatus;
  onAction?: () => void;
}) {
  const soon = status === "soon";
  return (
    <div className="flex flex-col rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Mark icon={icon} name={name} />
          <span className="truncate text-[13px] font-medium text-foreground">{name}</span>
        </div>
        <StatusChip tone={status === "connected" ? "verified" : "neutral"} dot={status === "connected"}>
          {status === "connected" ? "Connected" : status === "available" ? "Available" : "Coming soon"}
        </StatusChip>
      </div>
      <p className="mt-2.5 line-clamp-2 min-h-[34px] text-[12px] leading-relaxed text-muted">
        {description}
      </p>
      <div className="mt-3 flex">
        {soon ? (
          <button
            type="button"
            disabled
            className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3 text-[12px] text-faint opacity-60"
          >
            Soon
          </button>
        ) : (
          <button
            type="button"
            onClick={onAction}
            className="inline-flex h-8 items-center rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            {status === "connected" ? "Configure" : "Connect"}
          </button>
        )}
      </div>
    </div>
  );
}

/* Runtime drawer: the SDK handler snippet plus any polling runtimes. */
function RuntimeDrawer({ runtimes, onClose }: { runtimes: Runtime[]; onClose: () => void }) {
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        <DrawerHeader
          mark={<Code size={16} className="text-foreground" />}
          title="Your runtime (SDK)"
          onClose={onClose}
        />
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <p className="text-[12.5px] text-muted">
            In-process compensation handlers registered from your agent code. Matched first when
            warg needs to undo an action.
          </p>
          <div className="mt-3">
            <CodeBlock label="registerCompensation" code={SDK_SNIPPET} />
          </div>
          {runtimes.length > 0 ? (
            <div className="mt-4 overflow-hidden rounded-lg border border-border bg-card">
              <div className="divide-y divide-border">
                {runtimes.map((r) => (
                  <StateRow
                    key={r.agent_id}
                    leading={<StatusDot tone="verified" />}
                    name={r.agent_id}
                    meta={`${r.action_types.length} action ${r.action_types.length === 1 ? "type" : "types"} · seen ${relTime(r.last_seen)}`}
                  />
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-3 text-[12px] text-muted">
              No runtime is polling right now. Register a handler and the poller starts
              automatically.
            </p>
          )}
          <Link
            href="/docs/reversibility"
            className="mt-3 inline-flex w-fit items-center gap-1 text-[12px] text-accent underline-offset-2 hover:underline"
          >
            Executed vs recorded compensation <ArrowSquareOut size={12} />
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function WebhookDrawer({
  existing,
  onClose,
  onChanged,
}: {
  existing: Endpoint | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [url, setUrl] = useState(existing?.url ?? "");
  const [enabled, setEnabled] = useState(existing?.enabled ?? true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [freshSecret, setFreshSecret] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const save = async () => {
    setBusy(true);
    setErr(null);
    setFreshSecret(null);
    try {
      const r = await fetch("/api/compensation-endpoints", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: ACCOUNT, url: url.trim(), enabled }),
      });
      const d = await r.json();
      if (!r.ok) setErr(d.message ?? "Could not save the endpoint.");
      else {
        setFreshSecret(d.signing_secret ?? null);
        if (!d.signing_secret) onChanged();
      }
    } catch {
      setErr("Could not save the endpoint.");
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    setTestStatus(null);
    try {
      const r = await fetch("/api/compensation-endpoints/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: ACCOUNT }),
      });
      const d = await r.json();
      setTestStatus(d.status ? `HTTP ${d.status}` : (d.message ?? "unreachable"));
    } catch {
      setTestStatus("unreachable");
    } finally {
      setTesting(false);
    }
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        <DrawerHeader
          mark={<Lightning size={16} weight="bold" className="text-foreground" />}
          title="Compensation webhook"
          onClose={onClose}
        />

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <label className="text-[12px] font-medium text-foreground" htmlFor="wh-url">
            Endpoint URL
          </label>
          <input
            id="wh-url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://your-app.example.com/warg/compensations"
            className={drawerInput}
          />
          <p className="mt-1.5 text-[12px] text-muted">
            warg POSTs the compensation context here, signed with HMAC-SHA256.
          </p>

          {existing && (
            <div className="mt-4">
              <Row label="Enabled">
                <Switch
                  checked={enabled}
                  onChange={() => setEnabled((v) => !v)}
                  label="Webhook enabled"
                />
              </Row>
            </div>
          )}

          {freshSecret && (
            <div className="mt-4">
              <p className="mb-1.5 text-[12px] text-muted">
                Signing secret — shown once. Store it now; afterwards only the last 4
                characters remain visible.
              </p>
              <CopyField value={freshSecret} />
            </div>
          )}

          {existing && (
            <div className="mt-5 flex items-center justify-between gap-2">
              <span className="text-[12px] text-muted">Send a sample event.</span>
              <div className="flex items-center gap-2">
                {testStatus && (
                  <code
                    className={cn(
                      "font-mono text-[12px] tabular-nums",
                      testStatus.startsWith("HTTP 2") ? "text-verified" : "text-tampered",
                    )}
                  >
                    {testStatus}
                  </code>
                )}
                <button
                  type="button"
                  onClick={() => void sendTest()}
                  disabled={testing}
                  className={drawerGhostBtn}
                >
                  <Lightning size={13} weight="bold" />
                  {testing ? "Sending…" : "Send test event"}
                </button>
              </div>
            </div>
          )}

          {err && (
            <p className="mt-3 flex items-start gap-1.5 text-[12px] text-tampered">
              <Warning size={13} weight="fill" className="mt-px shrink-0" /> {err}
            </p>
          )}
        </div>

        <DrawerFooter
          onClose={freshSecret ? onChanged : onClose}
          closeLabel={freshSecret ? "Done" : "Cancel"}
          primary={
            <button
              type="button"
              onClick={() => void save()}
              disabled={busy || !url.trim().startsWith("http")}
              className={drawerPrimaryBtn}
            >
              {busy ? (
                <>
                  <CircleNotch size={14} weight="bold" className="animate-spin" /> Saving…
                </>
              ) : (
                "Save webhook"
              )}
            </button>
          }
        />
      </SheetContent>
    </Sheet>
  );
}

/* ── Slack configure drawer ──────────────────────────────────────────────── */

function SlackDrawer({
  existing,
  onClose,
  onChanged,
}: {
  existing: Connector | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [botToken, setBotToken] = useState("");
  const [signingSecret, setSigningSecret] = useState("");
  const [channelId, setChannelId] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const canSave =
    botToken.trim().startsWith("xoxb-") &&
    signingSecret.trim().length >= 8 &&
    channelId.trim().length >= 4;

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/connectors", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          account_id: ACCOUNT,
          provider: "slack",
          slack: {
            bot_token: botToken.trim(),
            signing_secret: signingSecret.trim(),
            channel_id: channelId.trim(),
          },
        }),
      });
      const d = await r.json();
      if (!r.ok) setErr(d.message ?? "Could not save the Slack connector.");
      else onChanged();
    } catch {
      setErr("Could not save the Slack connector.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    setRemoving(true);
    setErr(null);
    try {
      const r = await fetch(`/api/connectors/${existing.id}?account_id=${ACCOUNT}`, {
        method: "DELETE",
      });
      if (!r.ok) setErr("Could not remove the connector.");
      else onChanged();
    } catch {
      setErr("Could not remove the connector.");
    } finally {
      setRemoving(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    setTestStatus(null);
    try {
      const r = await fetch("/api/slack/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: ACCOUNT }),
      });
      const d = await r.json();
      setTestStatus(d.ok ? "delivered" : (d.error ?? "failed"));
    } catch {
      setTestStatus("unreachable");
    } finally {
      setTesting(false);
    }
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        <DrawerHeader
          mark={<SlackLogo size={16} className="text-foreground" />}
          title="Configure Slack"
          onClose={onClose}
        />

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <label className="text-[12px] font-medium text-foreground" htmlFor="slack-token">
            Bot token
          </label>
          <input
            id="slack-token"
            type="password"
            value={botToken}
            onChange={(e) => setBotToken(e.target.value)}
            placeholder={existing ? "xoxb-… (paste a new token to replace)" : "xoxb-…"}
            className={drawerInput}
          />
          <p className="mt-1.5 text-[12px] text-muted">
            Needs the <code className="font-mono text-[11px]">chat:write</code> scope. Encrypted at
            rest and never shown again.
          </p>

          <label
            className="mt-4 block text-[12px] font-medium text-foreground"
            htmlFor="slack-secret"
          >
            Signing secret
          </label>
          <input
            id="slack-secret"
            type="password"
            value={signingSecret}
            onChange={(e) => setSigningSecret(e.target.value)}
            placeholder="From your Slack app’s Basic Information page"
            className={drawerInput}
          />

          <label
            className="mt-4 block text-[12px] font-medium text-foreground"
            htmlFor="slack-channel"
          >
            Channel ID
          </label>
          <input
            id="slack-channel"
            value={channelId}
            onChange={(e) => setChannelId(e.target.value)}
            placeholder={existing ? `${existing.key_hint} (current)` : "C0123456789"}
            className={cn(drawerInput, "tabular-nums")}
          />

          <div className="mt-5">
            <p className="mb-1.5 text-[12px] font-medium text-foreground">Setup</p>
            <ol className="list-decimal space-y-1 pl-4 text-[12px] leading-relaxed text-muted">
              <li>Create a Slack app and install it to your workspace.</li>
              <li>
                Add the <code className="font-mono text-[11px]">chat:write</code> bot scope and
                invite the bot to your approvals channel.
              </li>
              <li>Enable Interactivity on the app.</li>
              <li>
                Set the request URL to{" "}
                <code className="font-mono text-[11px]">/api/slack/interactions</code> on this
                deployment.
              </li>
            </ol>
            <Link
              href="/docs/approvals"
              className="mt-2 inline-flex items-center gap-1 text-[12px] text-accent underline-offset-2 hover:underline"
            >
              Deciding from Slack <ArrowSquareOut size={12} />
            </Link>
          </div>

          {existing && (
            <div className="mt-4 flex items-center justify-between gap-2">
              <span className="text-[12px] text-muted">Send a sample approval card.</span>
              <div className="flex items-center gap-2">
                {testStatus && (
                  <code
                    className={cn(
                      "font-mono text-[12px]",
                      testStatus === "delivered" ? "text-verified" : "text-tampered",
                    )}
                  >
                    {testStatus}
                  </code>
                )}
                <button
                  type="button"
                  onClick={() => void sendTest()}
                  disabled={testing}
                  className={drawerGhostBtn}
                >
                  <Lightning size={13} weight="bold" />
                  {testing ? "Sending…" : "Send test message"}
                </button>
              </div>
            </div>
          )}

          {err && (
            <p className="mt-3 flex items-start gap-1.5 text-[12px] text-tampered">
              <Warning size={13} weight="fill" className="mt-px shrink-0" /> {err}
            </p>
          )}
        </div>

        <DrawerFooter
          onClose={onClose}
          remove={existing ? { onRemove: () => void remove(), busy: removing || busy } : undefined}
          primary={
            <button
              type="button"
              onClick={() => void save()}
              disabled={busy || !canSave}
              className={drawerPrimaryBtn}
            >
              {busy ? (
                <>
                  <CircleNotch size={14} weight="bold" className="animate-spin" /> Saving…
                </>
              ) : (
                "Save"
              )}
            </button>
          }
        />
      </SheetContent>
    </Sheet>
  );
}

/* ── Stripe configure drawer ─────────────────────────────────────────────── */

function StripeDrawer({
  existing,
  onClose,
  onChanged,
}: {
  existing: Connector | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/connectors", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: ACCOUNT, provider: "stripe", key: key.trim() }),
      });
      const d = await r.json();
      if (!r.ok) setErr(d.message ?? "Could not save the key.");
      else onChanged();
    } catch {
      setErr("Could not save the key.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    setRemoving(true);
    setErr(null);
    try {
      const r = await fetch(`/api/connectors/${existing.id}?account_id=${ACCOUNT}`, {
        method: "DELETE",
      });
      if (!r.ok) setErr("Could not remove the connector.");
      else onChanged();
    } catch {
      setErr("Could not remove the connector.");
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        <DrawerHeader
          mark={<SiStripe size={16} className="text-foreground" />}
          title="Configure Stripe"
          onClose={onClose}
        />

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <label className="text-[12px] font-medium text-foreground" htmlFor="stripe-key">
            Restricted key
          </label>
          <input
            id="stripe-key"
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={existing ? `rk_…${existing.key_hint} (paste a new key to replace)` : "rk_live_…"}
            className={drawerInput}
          />
          <p className="mt-2 text-[12px] leading-relaxed text-muted">
            Use a restricted key with write access to Refunds, Subscriptions, and Customers
            only. Encrypted at rest (AES-256-GCM) and never shown again.
          </p>

          {err && (
            <p className="mt-3 flex items-start gap-1.5 text-[12px] text-tampered">
              <Warning size={13} weight="fill" className="mt-px shrink-0" /> {err}
            </p>
          )}
        </div>

        <DrawerFooter
          onClose={onClose}
          remove={existing ? { onRemove: () => void remove(), busy: removing || busy } : undefined}
          primary={
            <button
              type="button"
              onClick={() => void save()}
              disabled={busy || key.trim().length < 8}
              className={drawerPrimaryBtn}
            >
              {busy ? (
                <>
                  <CircleNotch size={14} weight="bold" className="animate-spin" /> Saving…
                </>
              ) : (
                "Save"
              )}
            </button>
          }
        />
      </SheetContent>
    </Sheet>
  );
}

/* ── Shared drawer chrome ────────────────────────────────────────────────── */

function DrawerHeader({
  mark,
  title,
  onClose,
}: {
  mark: React.ReactNode;
  title: string;
  onClose: () => void;
}) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border bg-background">
          {mark}
        </span>
        <SheetTitle asChild>
          <h2 className="truncate font-mono text-[13px] font-medium text-foreground">{title}</h2>
        </SheetTitle>
      </div>
      <SheetClose
        aria-label="Close"
        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        <X size={16} />
      </SheetClose>
    </header>
  );
}

function DrawerFooter({
  onClose,
  closeLabel = "Cancel",
  remove,
  primary,
}: {
  onClose: () => void;
  closeLabel?: string;
  remove?: { onRemove: () => void; busy: boolean };
  primary: React.ReactNode;
}) {
  return (
    <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-5 py-3.5">
      {remove ? (
        <button
          type="button"
          onClick={remove.onRemove}
          disabled={remove.busy}
          className="inline-flex h-8 items-center rounded-md px-2.5 text-[12.5px] text-tampered outline-none transition-colors duration-150 hover:bg-tampered/10 focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
        >
          {remove.busy ? "Removing…" : "Remove"}
        </button>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3.5 text-[12.5px] text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          {closeLabel}
        </button>
        {primary}
      </div>
    </footer>
  );
}

const drawerInput =
  "mt-1.5 h-9 w-full rounded-md border border-border bg-inset px-2.5 font-mono text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30";

const drawerGhostBtn =
  "inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50";

const drawerPrimaryBtn =
  "inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-60";

/* ── helpers ─────────────────────────────────────────────────────────────── */

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function relTime(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.round(m / 60)}h ago`;
}
