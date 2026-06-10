"use client";

/*
 * CONNECTORS — the executors behind warg's undo, in matching order:
 *
 *   1. Your runtime (SDK)     — in-process handlers, seen via the job poller.
 *   2. Compensation webhook   — a signed POST to your endpoint.
 *   3. Built-in connectors    — Stripe first (GitHub, Slack later).
 *
 * Rules decide IF a compensation may run; executors decide HOW. When nothing
 * here matches, undo records against warg's derived world state only and the
 * console labels it "recorded only".
 *
 * Composed from the shared settings primitives (Section/Row/Divider/Switch +
 * CopyField) and the same 480px Sheet drawer the rule builder uses.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowSquareOut,
  Check,
  CircleNotch,
  Copy,
  Lightning,
  SlackLogo,
  Warning,
  X,
} from "@phosphor-icons/react";
import { SiStripe } from "@icons-pack/react-simple-icons";
import { Sheet, SheetContent, SheetTitle, SheetClose } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Section, Row, Divider, Switch } from "../ui";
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
      <RuntimeSection />
      <WebhookSection />
      <NotificationsSection />
      <BuiltInSection />
    </>
  );
}

/* ── 1. Your runtime (SDK) ───────────────────────────────────────────────── */

function RuntimeSection() {
  const [runtimes, setRuntimes] = useState<Runtime[] | null>(null);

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
    >
      {runtimes === null ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-full" />
          <Skeleton className="h-7 w-2/3" />
        </div>
      ) : runtimes.length === 0 ? (
        <div className="flex flex-col gap-2.5">
          <p className="text-[12.5px] text-muted">
            No runtime is polling right now. Register a handler and the poller starts
            automatically.
          </p>
          <CodeBlock code={SDK_SNIPPET} />
          <Link
            href="/docs/reversibility"
            className="inline-flex w-fit items-center gap-1 text-[12px] text-accent underline-offset-2 hover:underline"
          >
            Executed vs recorded compensation <ArrowSquareOut size={12} />
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {runtimes.map((r, i) => (
            <div key={r.agent_id} className="flex flex-col gap-3">
              {i > 0 && <Divider />}
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-verified" />
                    <code className="truncate font-mono text-[12.5px] text-foreground">
                      {r.agent_id}
                    </code>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 pl-3.5">
                    {r.action_types.map((t) => (
                      <code
                        key={t}
                        className="rounded bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-secondary"
                      >
                        {t}
                      </code>
                    ))}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-faint">
                  seen {relTime(r.last_seen)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

/* ── 2. Compensation webhook ─────────────────────────────────────────────── */

function WebhookSection() {
  const [endpoint, setEndpoint] = useState<Endpoint | null | undefined>(undefined);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  /** The signing secret, shown exactly once after save. */
  const [freshSecret, setFreshSecret] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/compensation-endpoints?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setEndpoint(d.endpoint ?? null);
        if (d.endpoint?.url) setUrl(d.endpoint.url);
      })
      .catch(() => setEndpoint(null));
  }, []);
  useEffect(load, [load]);

  const save = async () => {
    setBusy(true);
    setErr(null);
    setFreshSecret(null);
    setTestStatus(null);
    try {
      const r = await fetch("/api/compensation-endpoints", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: ACCOUNT, url: url.trim(), enabled: true }),
      });
      const d = await r.json();
      if (!r.ok) {
        setErr(d.message ?? "Could not save the endpoint.");
      } else {
        setFreshSecret(d.signing_secret ?? null);
        setEndpoint(d.endpoint ?? null);
      }
    } catch {
      setErr("Could not save the endpoint.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async () => {
    if (!endpoint) return;
    const next = !endpoint.enabled;
    setEndpoint({ ...endpoint, enabled: next }); // optimistic
    try {
      const r = await fetch("/api/compensation-endpoints", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: ACCOUNT, enabled: next }),
      });
      if (!r.ok) load();
    } catch {
      load();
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
    <Section
      title="Compensation webhook"
      description="warg POSTs the compensation context to your endpoint, HMAC-SHA256 signed. Matched second."
    >
      {endpoint === undefined ? (
        <Skeleton className="h-9 w-full" />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://your-app.example.com/warg/compensations"
              className="h-9 flex-1 rounded-md border border-border bg-inset px-2.5 font-mono text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
            />
            <button
              type="button"
              onClick={() => void save()}
              disabled={busy || !url.trim().startsWith("http")}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
            >
              {busy ? "Saving…" : endpoint ? "Replace" : "Save"}
            </button>
          </div>

          {err && (
            <p className="flex items-start gap-1.5 text-[12px] text-tampered">
              <Warning size={13} weight="fill" className="mt-px shrink-0" /> {err}
            </p>
          )}

          {freshSecret && (
            <div className="flex flex-col gap-1.5 rounded-md border border-border bg-background p-3">
              <span className="text-[12px] font-medium text-foreground">Signing secret</span>
              <p className="text-[12px] text-muted">
                Shown once. Store it now; afterwards only the last 4 characters remain visible.
              </p>
              <CopyField value={freshSecret} />
            </div>
          )}

          {endpoint && (
            <>
              <Divider />
              <Row label="Signing secret">
                <code className="font-mono text-[12px] text-muted">
                  whsec_…{endpoint.secret_hint}
                </code>
              </Row>
              <Row label="Enabled">
                <Switch checked={endpoint.enabled} onChange={() => void toggle()} label="Webhook enabled" />
              </Row>
              <Row label="Delivery check">
                <div className="flex items-center gap-2">
                  {testStatus && (
                    <code
                      className={cn(
                        "font-mono text-[12px]",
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
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
                  >
                    <Lightning size={13} weight="bold" />
                    {testing ? "Sending…" : "Send test event"}
                  </button>
                </div>
              </Row>
            </>
          )}
        </div>
      )}
    </Section>
  );
}

/* ── 3. Notifications (Slack approvals) ──────────────────────────────────── */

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
      description="Pending approvals are posted to Slack with Approve and Deny buttons. Same decision path as the console."
    >
      {connectors === null ? (
        <Skeleton className="h-10 w-full" />
      ) : (
        <ConnectorRow
          mark={<SlackLogo size={18} className="text-foreground" />}
          name="Slack"
          description="One card per held action; one click decides it."
          connected={Boolean(slack)}
          hint={slack?.key_hint}
          onConfigure={() => setConfiguring(true)}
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

/* Slack configure drawer — the same 480px Sheet primitive as the rule builder. */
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

  const inputCls =
    "mt-1.5 h-9 w-full rounded-md border border-border bg-inset px-2.5 font-mono text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30";

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-md border border-border bg-background">
              <SlackLogo size={16} className="text-foreground" />
            </span>
            <SheetTitle asChild>
              <h2 className="text-[14px] font-semibold text-foreground">Configure Slack</h2>
            </SheetTitle>
          </div>
          <SheetClose
            aria-label="Close"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <X size={16} />
          </SheetClose>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <label className="text-[12px] font-medium text-foreground">Bot token</label>
          <input
            type="password"
            value={botToken}
            onChange={(e) => setBotToken(e.target.value)}
            placeholder={existing ? "xoxb-… (paste a new token to replace)" : "xoxb-…"}
            className={inputCls}
          />
          <p className="mt-1.5 text-[12px] text-muted">
            Needs the <code className="font-mono text-[11px]">chat:write</code> scope. Encrypted at
            rest and never shown again.
          </p>

          <label className="mt-4 block text-[12px] font-medium text-foreground">
            Signing secret
          </label>
          <input
            type="password"
            value={signingSecret}
            onChange={(e) => setSigningSecret(e.target.value)}
            placeholder="From your Slack app's Basic Information page"
            className={inputCls}
          />

          <label className="mt-4 block text-[12px] font-medium text-foreground">Channel ID</label>
          <input
            value={channelId}
            onChange={(e) => setChannelId(e.target.value)}
            placeholder={existing ? `${existing.key_hint} (current)` : "C0123456789"}
            className={inputCls}
          />

          <div className="mt-5 rounded-md border border-border bg-background p-3">
            <span className="text-[12px] font-medium text-foreground">Setup</span>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[12px] leading-relaxed text-muted">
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
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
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
              disabled={busy || !canSave}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-60"
            >
              {busy ? (
                <>
                  <CircleNotch size={14} weight="bold" className="animate-spin" /> Saving…
                </>
              ) : (
                "Save"
              )}
            </button>
          </div>
        </footer>
      </SheetContent>
    </Sheet>
  );
}

/* ── 4. Built-in connectors ──────────────────────────────────────────────── */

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
      title="Built-in connectors"
      description="warg acts on the external system directly with a restricted key. Matched last."
    >
      {connectors === null ? (
        <Skeleton className="h-10 w-full" />
      ) : (
        <ConnectorRow
          mark={<SiStripe size={18} className="text-foreground" />}
          name="Stripe"
          description="Refund charges, cancel subscriptions, debit customer balances."
          connected={Boolean(stripe)}
          hint={stripe ? `rk_…${stripe.key_hint}` : undefined}
          onConfigure={() => setConfiguring(true)}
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

/*
 * ConnectorRow — generic, so later connectors (GitHub, Slack) reuse it:
 * brand mark, name, status chip, Configure.
 */
function ConnectorRow({
  mark,
  name,
  description,
  connected,
  hint,
  onConfigure,
}: {
  mark: React.ReactNode;
  name: string;
  description: string;
  connected: boolean;
  hint?: string;
  onConfigure: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-border bg-background">
          {mark}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-foreground">{name}</span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
                connected ? "bg-verified/10 text-verified" : "bg-pending/10 text-pending",
              )}
            >
              <span className="h-1 w-1 rounded-full bg-current" />
              {connected ? (
                <span className="font-mono">Connected{hint ? ` · ${hint}` : ""}</span>
              ) : (
                "Not connected"
              )}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[12px] text-muted">{description}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onConfigure}
        className="inline-flex h-8 shrink-0 items-center rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        Configure
      </button>
    </div>
  );
}

/* Stripe configure drawer — the same 480px Sheet primitive as the rule builder. */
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
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-md border border-border bg-background">
              <SiStripe size={16} className="text-foreground" />
            </span>
            <SheetTitle asChild>
              <h2 className="text-[14px] font-semibold text-foreground">Configure Stripe</h2>
            </SheetTitle>
          </div>
          <SheetClose
            aria-label="Close"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <X size={16} />
          </SheetClose>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <label className="text-[12px] font-medium text-foreground">Restricted key</label>
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={existing ? `rk_…${existing.key_hint} (paste a new key to replace)` : "rk_live_…"}
            className="mt-1.5 h-9 w-full rounded-md border border-border bg-inset px-2.5 font-mono text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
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
              disabled={busy || key.trim().length < 8}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-60"
            >
              {busy ? (
                <>
                  <CircleNotch size={14} weight="bold" className="animate-spin" /> Saving…
                </>
              ) : (
                "Save"
              )}
            </button>
          </div>
        </footer>
      </SheetContent>
    </Sheet>
  );
}

/* ── Pieces ──────────────────────────────────────────────────────────────── */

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

function relTime(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.round(m / 60)}h ago`;
}
