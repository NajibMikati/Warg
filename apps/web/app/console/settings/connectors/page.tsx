"use client";

/*
 * CONNECTORS — outbound: how warg acts on the world when you undo, plus where
 * it asks humans for approval. A catalog of ConnectorCards grouped by category;
 * functional ones (Stripe, Slack, Compensation webhook, your runtime/SDK) open
 * the existing 480px configuration Sheet, the rest are roadmap placeholders.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowSquareOut,
  CircleNotch,
  Code,
  Lightning,
  Warning,
  X,
} from "@phosphor-icons/react";
import { Sheet, SheetContent, SheetTitle, SheetClose } from "@/components/ui/sheet";
import {
  PageHeader,
  ScaffoldContainer,
  ScaffoldSection,
  Row,
  Switch,
  StateRow,
  StatusChip,
  CodeBlock,
} from "../ui";
import { BrandMark } from "../brand-marks";
import { CopyField } from "../copy";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import {
  NATIVE_CARDS,
  SLACK_CARD,
  SOON_CARDS,
  MCP_UNIVERSAL,
  CAPABILITY_LABEL,
  type CatalogCard,
  type CatalogDrawer,
} from "@/lib/connectors/catalog";
import { connectorById } from "@/lib/connectors/registry";

const SDK_COLOR = "#5B5BD6";
const WEBHOOK_COLOR = "#E0992B";

/* The two platform-primitive arms (not external-system descriptors, but real). */
const SDK_CARD: CatalogCard = {
  name: "Your runtime (SDK)",
  category: "Developer",
  description: "In-process compensation handlers registered from your agent code. Matched first.",
  status: "configurable",
  labels: [CAPABILITY_LABEL.compensates],
  drawer: "runtime",
};
const WEBHOOK_CARD: CatalogCard = {
  name: "Compensation webhook",
  category: "Developer",
  description: "A signed POST of the compensation context to your endpoint. Matched second.",
  status: "configurable",
  labels: [CAPABILITY_LABEL.compensates],
  drawer: "webhook",
};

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

/* Non-sensitive OAuth outcome codes → human copy (every error names a next step). */
const OAUTH_ERROR: Record<string, string> = {
  oauth_failed: "OAuth did not complete. Try connecting again, or use an API key.",
  oauth_unconfigured: "OAuth is not set up on this deployment. Connect with an API key instead.",
  encryption_unconfigured: "Set APP_ENCRYPTION_KEY to store the connection, then try again.",
  missing_scope: "The grant did not include the access this connector needs. Reconnect and approve all scopes.",
  unknown_connector: "That connector is not available.",
  unknown_account: "No matching account for this connection.",
  store_error: "Could not save the connection. Try again.",
};
const PASTE_DRAWERS: ReadonlySet<string> = new Set(["github", "shopify", "postgres", "stripe"]);

type DrawerKind = CatalogDrawer;

export default function ConnectorsPage() {
  const [connectors, setConnectors] = useState<Connector[] | null>(null);
  const [endpoint, setEndpoint] = useState<Endpoint | null | undefined>(undefined);
  const [runtimes, setRuntimes] = useState<Runtime[] | null>(null);
  const [drawer, setDrawer] = useState<DrawerKind | null>(null);
  const [manage, setManage] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "verified" | "tampered"; text: string } | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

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

  // Handle the OAuth round-trip return: ?connected / ?error open the right state,
  // ?connect=<id> opens the API-key paste fallback. The params are then cleared.
  useEffect(() => {
    const connected = searchParams.get("connected");
    const error = searchParams.get("error");
    const connect = searchParams.get("connect");
    if (!connected && !error && !connect) return;
    if (connected) {
      setNotice({ tone: "verified", text: `Connected ${connected}.` });
      loadConnectors();
    } else if (error) {
      setNotice({ tone: "tampered", text: OAUTH_ERROR[error] ?? "Could not connect." });
    } else if (connect && PASTE_DRAWERS.has(connect)) {
      setDrawer(connect as DrawerKind);
    }
    router.replace("/console/settings/connectors");
  }, [searchParams, router, loadConnectors]);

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

  const byProvider = (p: string) => connectors?.find((c) => c.provider === p) ?? null;
  const slack = byProvider("slack");
  const stripe = byProvider("stripe");
  const runtimeConnected = (runtimes?.length ?? 0) > 0;
  const close = () => setDrawer(null);

  // One-click: full-page navigate to the connect route, which 302s straight to
  // the provider (or to the api-key paste path when OAuth is unavailable).
  const connectOAuth = (id: string) => {
    window.location.href = `/api/connectors/${id}/connect?account_id=${ACCOUNT}`;
  };

  // The catalog, honest by construction: native labels come from the real
  // descriptors, soon cards carry only "Coming soon". Order keeps the four
  // executing connectors and the two platform arms first.
  const CATALOG: CatalogCard[] = [...NATIVE_CARDS, SLACK_CARD, SDK_CARD, WEBHOOK_CARD, ...SOON_CARDS];
  const CATEGORY_ORDER: CatalogCard["category"][] = [
    "Payments",
    "Developer",
    "Communication",
    "Data",
    "CRM",
    "Infrastructure",
    "Productivity",
    "Universal",
  ];
  const groups = CATEGORY_ORDER.map((label) => ({
    label,
    cards: CATALOG.filter((c) => c.category === label),
  })).filter((g) => g.cards.length > 0);

  const isConnected = (card: CatalogCard): boolean => {
    if (card.drawer === "runtime") return runtimeConnected;
    if (card.drawer === "webhook") return Boolean(endpoint);
    if (card.drawer === "slack") return Boolean(slack);
    if (card.connectorId) return Boolean(byProvider(card.connectorId));
    if (card.drawer) return Boolean(byProvider(card.drawer));
    return false;
  };
  const markFor = (card: CatalogCard) => {
    if (card.drawer === "runtime") return <BrandMark name="SDK" icon={Code} color={SDK_COLOR} />;
    if (card.drawer === "webhook") return <BrandMark name="Webhook" icon={Lightning} color={WEBHOOK_COLOR} />;
    return <BrandMark name={card.name} />;
  };

  return (
    <ScaffoldContainer>
      <PageHeader
        title="Connectors"
        description="Outbound. How warg acts on the world when you undo, and where it asks a human to approve."
      />

      <ScaffoldSection
        title="Universal connector"
        description="Anything without a native connector is still captured and governed."
      >
        <McpUniversalCard />
      </ScaffoldSection>

      <ScaffoldSection
        title="Connectors"
        description="Native connectors execute the inverse with your own credentials. Each card shows exactly what it can do; coming-soon cards do not pretend to execute."
      >
        {notice && (
          <p
            aria-live="polite"
            className={cn(
              "mb-1 flex items-start gap-1.5 text-[12px]",
              notice.tone === "verified" ? "text-verified" : "text-tampered",
            )}
          >
            {notice.tone === "tampered" && (
              <Warning size={13} weight="fill" className="mt-px shrink-0" />
            )}
            {notice.text}
          </p>
        )}
        <div className="flex flex-col gap-7">
          {groups.map((g) => (
            <ConnectorGroup key={g.label} label={g.label}>
              {g.cards.map((card) => {
                const connected = card.status !== "soon" && isConnected(card);
                const oauth = Boolean(card.oauth) && Boolean(card.connectorId);
                let onAction: (() => void) | undefined;
                let primaryLabel: string | undefined;
                let secondary: { label: string; onClick: () => void } | undefined;
                if (card.status === "soon") {
                  /* no action */
                } else if (oauth) {
                  if (connected) {
                    primaryLabel = "Disconnect";
                    onAction = () => setManage(card.connectorId!);
                  } else {
                    primaryLabel = "Connect";
                    onAction = () => connectOAuth(card.connectorId!);
                    if (card.drawer)
                      secondary = { label: "Use API key", onClick: () => setDrawer(card.drawer!) };
                  }
                } else if (card.drawer) {
                  onAction = () => setDrawer(card.drawer!);
                }
                return (
                  <ConnectorCard
                    key={card.name}
                    mark={markFor(card)}
                    name={card.name}
                    description={card.description}
                    labels={card.labels}
                    status={card.status === "soon" ? "soon" : connected ? "connected" : "available"}
                    onAction={onAction}
                    primaryLabel={primaryLabel}
                    secondary={secondary}
                  />
                );
              })}
            </ConnectorGroup>
          ))}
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
      {(drawer === "github" || drawer === "shopify" || drawer === "postgres") && (
        <NativeConnectorDrawer
          provider={drawer}
          existing={byProvider(drawer)}
          onClose={close}
          onChanged={() => {
            close();
            loadConnectors();
          }}
        />
      )}
      {manage && (
        <OAuthManageDrawer
          provider={manage}
          existing={byProvider(manage)}
          onReconnect={() => connectOAuth(manage)}
          onClose={() => setManage(null)}
          onChanged={() => {
            setManage(null);
            loadConnectors();
          }}
        />
      )}
    </ScaffoldContainer>
  );
}

/* ── OAuth manage drawer (connected via OAuth → Disconnect / Reconnect) ────── */

function OAuthManageDrawer({
  provider,
  existing,
  onReconnect,
  onClose,
  onChanged,
}: {
  provider: string;
  existing: Connector | null;
  onReconnect: () => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const connector = connectorById(provider);
  const [removing, setRemoving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const disconnect = async () => {
    if (!existing) return;
    setRemoving(true);
    setErr(null);
    try {
      const r = await fetch(`/api/connectors/${existing.id}?account_id=${ACCOUNT}`, {
        method: "DELETE",
      });
      if (!r.ok) setErr("Could not disconnect.");
      else onChanged();
    } catch {
      setErr("Could not disconnect.");
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        <DrawerHeader
          mark={<BrandMark name={connector?.name ?? provider} size="sm" />}
          title={`${connector?.name ?? provider} connection`}
          onClose={onClose}
        />
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="flex items-center gap-2">
            <StatusChip tone="verified">Connected via OAuth</StatusChip>
            {existing?.key_hint && (
              <code className="font-mono text-[12px] text-muted">{existing.key_hint}</code>
            )}
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-muted">
            warg acts with your own granted token. Composio holds and refreshes it for this
            deployment; warg reads it only when it executes an inverse. Disconnecting clears the
            stored token and stops warg from acting through {connector?.name ?? provider}.
          </p>
          <button
            type="button"
            onClick={onReconnect}
            className="mt-3 inline-flex h-8 items-center rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            Reconnect
          </button>
          {err && (
            <p className="mt-3 flex items-start gap-1.5 text-[12px] text-tampered">
              <Warning size={13} weight="fill" className="mt-px shrink-0" /> {err}
            </p>
          )}
        </div>
        <DrawerFooter
          onClose={onClose}
          remove={
            existing
              ? {
                  onRemove: () => void disconnect(),
                  busy: removing,
                  label: "Disconnect",
                  busyLabel: "Disconnecting…",
                }
              : undefined
          }
          primary={
            <button type="button" onClick={onClose} className={drawerPrimaryBtn}>
              Done
            </button>
          }
        />
      </SheetContent>
    </Sheet>
  );
}

/* The universal MCP connector — captured + governed, no native connector needed. */
function McpUniversalCard() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <BrandMark name="MCP" icon={Lightning} color="#0EA5E9" />
        <div className="min-w-0">
          <span className="text-[13.5px] font-medium text-foreground">{MCP_UNIVERSAL.title}</span>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">{MCP_UNIVERSAL.description}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-1.5">
        {MCP_UNIVERSAL.labels.map((l) => (
          <CapabilityChip key={l} label={l} />
        ))}
      </div>
    </div>
  );
}

/* ── Catalog primitives ──────────────────────────────────────────────────── */

type ConnectorStatus = "connected" | "available" | "soon";

function ConnectorGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-faint">{label}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </div>
  );
}

/* A small, honest capability chip. JetBrains-free label text, hairline border. */
function CapabilityChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-border bg-foreground/[0.02] px-2 py-0.5 text-[10.5px] font-medium text-muted">
      {label}
    </span>
  );
}

function ConnectorCard({
  mark,
  name,
  description,
  labels,
  status,
  onAction,
  primaryLabel,
  secondary,
}: {
  mark?: React.ReactNode;
  name: string;
  description: string;
  labels?: string[];
  status: ConnectorStatus;
  onAction?: () => void;
  primaryLabel?: string;
  secondary?: { label: string; onClick: () => void };
}) {
  const soon = status === "soon";
  return (
    <div
      className={cn(
        "group flex flex-col rounded-xl border border-border bg-card p-4 transition-colors duration-150",
        !soon && "[@media(hover:hover)and(pointer:fine)]:hover:border-border-strong",
        soon && "opacity-[0.82]",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        {mark ?? <BrandMark name={name} />}
        {status === "connected" ? (
          <StatusChip tone="verified">Connected</StatusChip>
        ) : status === "soon" ? (
          <span className="rounded-full border border-border bg-foreground/[0.03] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-faint">
            Soon
          </span>
        ) : null}
      </div>
      <span className="mt-3 truncate text-[13.5px] font-medium text-foreground">{name}</span>
      <p className="mt-1 line-clamp-2 min-h-[34px] text-[12px] leading-relaxed text-muted">
        {description}
      </p>
      {labels && labels.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {labels.map((l) => (
            <CapabilityChip key={l} label={l} />
          ))}
        </div>
      )}
      {!soon && (
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={onAction}
            className="inline-flex h-8 items-center rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            {primaryLabel ?? (status === "connected" ? "Configure" : "Connect")}
          </button>
          {secondary && (
            <button
              type="button"
              onClick={secondary.onClick}
              className="inline-flex h-8 items-center rounded-md px-2 text-[12px] text-muted outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              {secondary.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* Runtime drawer: the SDK handler snippet plus any polling runtimes. */
function RuntimeDrawer({ runtimes, onClose }: { runtimes: Runtime[]; onClose: () => void }) {
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        <DrawerHeader
          mark={<BrandMark name="SDK" icon={Code} color={SDK_COLOR} size="sm" />}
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
          mark={<BrandMark name="Webhook" icon={Lightning} color={WEBHOOK_COLOR} size="sm" />}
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
          mark={<BrandMark name="Slack" size="sm" />}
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
          mark={<BrandMark name="Stripe" size="sm" />}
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

/* ── Native connector drawer (GitHub / Shopify / Postgres) ───────────────── */

/* Per-key field metadata: label, placeholder, and whether to mask it. */
const NATIVE_FIELDS: Record<string, { label: string; placeholder: string; secret: boolean }> = {
  token: { label: "Access token", placeholder: "ghp_… (a fine-scoped token)", secret: true },
  shop: { label: "Shop domain", placeholder: "your-store.myshopify.com", secret: false },
  access_token: { label: "Admin API access token", placeholder: "shpat_…", secret: true },
  connection_string: {
    label: "Connection string",
    placeholder: "postgres://user:password@host:5432/db",
    secret: true,
  },
};

const NATIVE_SANDBOX_ENV: Record<string, string> = {
  github: "WARG_GITHUB_API_BASE",
  shopify: "WARG_SHOPIFY_API_BASE",
  postgres: "WARG_POSTGRES_URL",
};

function NativeConnectorDrawer({
  provider,
  existing,
  onClose,
  onChanged,
}: {
  provider: "github" | "shopify" | "postgres";
  existing: Connector | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const connector = connectorById(provider);
  const keys = connector?.credentialKeys ?? [];
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const canSave = keys.every((k) => (values[k] ?? "").trim().length > 0);

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const config: Record<string, string> = {};
      for (const k of keys) config[k] = (values[k] ?? "").trim();
      const r = await fetch("/api/connectors", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: ACCOUNT, provider, config }),
      });
      const d = await r.json();
      if (!r.ok) setErr(d.message ?? "Could not save the connector.");
      else onChanged();
    } catch {
      setErr("Could not save the connector.");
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
          mark={<BrandMark name={connector?.name ?? provider} size="sm" />}
          title={`Configure ${connector?.name ?? provider}`}
          onClose={onClose}
        />

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {keys.map((k, i) => {
            const f = NATIVE_FIELDS[k] ?? { label: k, placeholder: "", secret: true };
            return (
              <div key={k} className={i === 0 ? "" : "mt-4"}>
                <label className="text-[12px] font-medium text-foreground" htmlFor={`native-${k}`}>
                  {f.label}
                </label>
                <input
                  id={`native-${k}`}
                  type={f.secret ? "password" : "text"}
                  value={values[k] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
                  placeholder={
                    existing && f.secret ? `•••• (paste a new value to replace)` : f.placeholder
                  }
                  className={drawerInput}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                />
              </div>
            );
          })}

          <p className="mt-3 text-[12px] leading-relaxed text-muted">
            Uses your own credentials. Stored encrypted at rest (AES-256-GCM) and decrypted only when
            warg executes an inverse; never shown again.
          </p>
          {provider === "postgres" && (
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              Postgres restores rows inside a transaction from captured prior state. With no captured
              prior state it refuses to act rather than guess.
            </p>
          )}
          <p className="mt-2 text-[12px] leading-relaxed text-faint">
            In dev, set <code className="font-mono text-[11px]">{NATIVE_SANDBOX_ENV[provider]}</code>{" "}
            to point at a sandbox.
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
        {mark}
        <SheetTitle asChild>
          <h2 className="truncate text-[14px] font-medium text-foreground">{title}</h2>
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
  remove?: { onRemove: () => void; busy: boolean; label?: string; busyLabel?: string };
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
          {remove.busy ? (remove.busyLabel ?? "Removing…") : (remove.label ?? "Remove")}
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
  "mt-1.5 h-9 w-full rounded-md border border-border bg-background px-2.5 font-mono text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30";

const drawerGhostBtn =
  "inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50";

const drawerPrimaryBtn =
  "inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-60";

/* ── helpers ─────────────────────────────────────────────────────────────── */

function relTime(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.round(m / 60)}h ago`;
}
