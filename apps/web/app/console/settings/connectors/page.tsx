"use client";

/*
 * CONNECTORS — how warg acts on the world when you undo, plus where it asks
 * humans for approval. Single-column Stripe/Linear list model: each section is
 * a full-width card of dense StateRows; every action edits in a 480px Sheet.
 *
 *   • Notifications        — Slack approval cards (same decision path).
 *   • Your runtime (SDK)   — in-process handlers, matched first.
 *   • Compensation webhook — a signed POST to your endpoint, matched second.
 *   • Connectors           — built-in executors (Stripe), matched last.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowSquareOut,
  CircleNotch,
  Lightning,
  SlackLogo,
  Warning,
  X,
} from "@phosphor-icons/react";
import { SiStripe } from "@icons-pack/react-simple-icons";
import { Sheet, SheetContent, SheetTitle, SheetClose } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PageHeader,
  Section,
  Row,
  Divider,
  Switch,
  StateRow,
  StatusDot,
  StatusChip,
  QuietButton,
  EmptyState,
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

export default function ConnectorsPage() {
  return (
    <>
      <PageHeader title="Connectors" description="How warg acts on the world when you undo." />
      <NotificationsSection />
      <RuntimeSection />
      <WebhookSection />
      <BuiltInSection />
    </>
  );
}

/* ── Notifications (Slack approvals) ─────────────────────────────────────── */

function NotificationsSection() {
  const [connectors, setConnectors] = useState<Connector[] | null>(null);
  const [configuring, setConfiguring] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/connectors?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setConnectors(d.connectors ?? []))
      .catch(() => setConnectors([]));
  }, []);
  useEffect(load, [load]);

  const slack = connectors?.find((c) => c.provider === "slack") ?? null;

  return (
    <Section
      title="Notifications"
      description="Pending approvals are posted to Slack with Approve and Deny buttons — the same decision path as the console."
      mode="list"
    >
      {connectors === null ? (
        <EmptyState>
          <Skeleton className="h-7 w-2/3" />
        </EmptyState>
      ) : (
        <StateRow
          leading={<SlackLogo size={16} className="text-foreground" />}
          name="Slack"
          mono={false}
          meta={
            slack
              ? `One card per held action; one click decides it`
              : "Post approval cards to a channel"
          }
          trailing={
            <>
              <StatusChip tone={slack ? "verified" : "neutral"} dot>
                {slack ? `Connected · ${slack.key_hint}` : "Not connected"}
              </StatusChip>
              <QuietButton onClick={() => setConfiguring(true)}>Configure</QuietButton>
            </>
          }
        />
      )}
      {configuring && (
        <SlackDrawer
          existing={slack}
          onClose={() => setConfiguring(false)}
          onChanged={() => {
            setConfiguring(false);
            load();
          }}
        />
      )}
    </Section>
  );
}

/* ── Your runtime (SDK) ──────────────────────────────────────────────────── */

function RuntimeSection() {
  const [runtimes, setRuntimes] = useState<Runtime[] | null>(null);
  const [viewing, setViewing] = useState<Runtime | null>(null);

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

  return (
    <Section
      title="Your runtime (SDK)"
      description="In-process compensation handlers registered from your agent code. Matched first."
      mode="list"
    >
      {runtimes === null ? (
        <EmptyState>
          <Skeleton className="h-7 w-2/3" />
        </EmptyState>
      ) : runtimes.length === 0 ? (
        <EmptyState>
          <p className="mb-2.5 text-[12.5px] text-muted">
            No runtime is polling right now. Register a handler and the poller starts
            automatically.
          </p>
          <CodeBlock label="registerCompensation" code={SDK_SNIPPET} />
          <Link
            href="/docs/reversibility"
            className="mt-2.5 inline-flex w-fit items-center gap-1 text-[12px] text-accent underline-offset-2 hover:underline"
          >
            Executed vs recorded compensation <ArrowSquareOut size={12} />
          </Link>
        </EmptyState>
      ) : (
        runtimes.map((r) => (
          <StateRow
            key={r.agent_id}
            leading={<StatusDot tone="verified" />}
            name={r.agent_id}
            meta={`${r.action_types.length} action ${r.action_types.length === 1 ? "type" : "types"} · seen ${relTime(r.last_seen)}`}
            trailing={<QuietButton onClick={() => setViewing(r)}>View</QuietButton>}
          />
        ))
      )}
      {viewing && <RuntimeDrawer runtime={viewing} onClose={() => setViewing(null)} />}
    </Section>
  );
}

/* Read-only drawer: the action-type list a runtime advertises. */
function RuntimeDrawer({ runtime, onClose }: { runtime: Runtime; onClose: () => void }) {
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        <DrawerHeader
          mark={<StatusDot tone="verified" />}
          title={runtime.agent_id}
          onClose={onClose}
        />
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <p className="text-[12.5px] text-muted">
            Compensation handlers this runtime advertises, seen {relTime(runtime.last_seen)}.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {runtime.action_types.map((t) => (
              <code
                key={t}
                className="rounded bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-secondary"
              >
                {t}
              </code>
            ))}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/* ── Compensation webhook ────────────────────────────────────────────────── */

function WebhookSection() {
  const [endpoint, setEndpoint] = useState<Endpoint | null | undefined>(undefined);
  const [configuring, setConfiguring] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/compensation-endpoints?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setEndpoint(d.endpoint ?? null))
      .catch(() => setEndpoint(null));
  }, []);
  useEffect(load, [load]);

  return (
    <Section
      title="Compensation webhook"
      description="warg POSTs the compensation context to your endpoint, HMAC-SHA256 signed. Matched second."
      mode="list"
    >
      {endpoint === undefined ? (
        <EmptyState>
          <Skeleton className="h-7 w-2/3" />
        </EmptyState>
      ) : (
        <StateRow
          leading={<StatusDot tone={endpoint?.enabled ? "verified" : "muted"} />}
          name={endpoint ? hostOf(endpoint.url) : "Not configured"}
          mono={Boolean(endpoint)}
          meta={endpoint ? `whsec_…${endpoint.secret_hint}` : "Receive signed compensation events"}
          trailing={
            <>
              {endpoint && (
                <StatusChip tone={endpoint.enabled ? "verified" : "neutral"} dot>
                  {endpoint.enabled ? "Enabled" : "Disabled"}
                </StatusChip>
              )}
              <QuietButton onClick={() => setConfiguring(true)}>Configure</QuietButton>
            </>
          }
        />
      )}
      {configuring && (
        <WebhookDrawer
          existing={endpoint ?? null}
          onClose={() => setConfiguring(false)}
          onChanged={() => {
            setConfiguring(false);
            load();
          }}
        />
      )}
    </Section>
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

/* ── Connectors (built-in executors) ─────────────────────────────────────── */

function BuiltInSection() {
  const [connectors, setConnectors] = useState<Connector[] | null>(null);
  const [configuring, setConfiguring] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/connectors?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setConnectors(d.connectors ?? []))
      .catch(() => setConnectors([]));
  }, []);
  useEffect(load, [load]);

  const stripe = connectors?.find((c) => c.provider === "stripe") ?? null;

  return (
    <Section
      title="Connectors"
      description="warg acts on the external system directly with a restricted key. Matched last."
      mode="list"
    >
      {connectors === null ? (
        <EmptyState>
          <Skeleton className="h-7 w-2/3" />
        </EmptyState>
      ) : (
        <StateRow
          leading={<SiStripe size={16} className="text-foreground" />}
          name="Stripe"
          mono={false}
          meta="Refund charges, cancel subscriptions, debit balances"
          trailing={
            <>
              <StatusChip tone={stripe ? "verified" : "neutral"} dot>
                {stripe ? `Connected · rk_…${stripe.key_hint}` : "Not connected"}
              </StatusChip>
              <QuietButton onClick={() => setConfiguring(true)}>Configure</QuietButton>
            </>
          }
        />
      )}
      {configuring && (
        <StripeDrawer
          existing={stripe}
          onClose={() => setConfiguring(false)}
          onChanged={() => {
            setConfiguring(false);
            load();
          }}
        />
      )}
    </Section>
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
