"use client";

/*
 * CONNECT — "Connect any agent in one line."
 *
 * The gateway lets any LLM agent route through Warg by swapping its base URL.
 * This tab shows: the gateway base URL, a provider-tabbed quickstart with the
 * account's REAL warg key auto-filled (copy-paste ready), the provider-key field
 * (encrypted on save, shown masked), and a live "waiting for first request"
 * indicator that lights up when the first call hits the gateway.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, ArrowsClockwise, Lock, Circle, Eye, EyeSlash, CaretRight, Plugs, Code } from "@phosphor-icons/react";
import { SiAnthropic, SiN8n } from "@icons-pack/react-simple-icons";
import { Section, Row } from "../ui";
import { CopyField } from "../copy";
import { useQuickstartKey } from "../use-quickstart-key";
import { cn } from "@/lib/utils";

type Provider = "openai" | "anthropic" | "n8n";

/* Brand marks via Simple Icons. OpenAI was delisted from Simple Icons for
 * trademark reasons, so it falls back to its text label. */
const PROVIDER_LOGO: Partial<
  Record<Provider, React.ComponentType<{ size?: number; className?: string }>>
> = {
  anthropic: SiAnthropic as React.ComponentType<{ size?: number; className?: string }>,
  n8n: SiN8n as React.ComponentType<{ size?: number; className?: string }>,
};

export function ConnectQuickstart({
  origin,
  account,
}: {
  origin: string;
  account: string;
}) {
  const { rawKey, prefix, loading, roll } = useQuickstartKey(account);
  const keyValue = rawKey ?? (prefix ? `${prefix}••••••••••••••••` : "warg_sk_…");

  const openaiBase = `${origin}/api/gateway/v1`;
  const anthropicBase = `${origin}/api/gateway`;

  return (
    <Section
      title="Connect"
      description="Two ways to connect. Pick the one that matches your agent, then use the values below."
    >
      {/* DECISION: which path is yours, stated first. */}
      <PathChooser />

      <div className="h-px bg-border" />

      {/* PRIMARY: configuration values a developer copies. */}
      <Row label="Gateway base URL (OpenAI)">
        <CopyField value={openaiBase} />
      </Row>
      <Row label="Gateway base URL (Anthropic)">
        <CopyField value={anthropicBase} />
      </Row>
      <Row label="API key">
        <ApiKeyField rawKey={rawKey} prefix={prefix} loading={loading} onRoll={roll} />
      </Row>

      <div className="h-px bg-border" />

      <ProviderKeyField account={account} />

      <div className="h-px bg-border" />

      <WaitingIndicator account={account} />

      {/* SECONDARY: the quickstart code, collapsed by default. */}
      <QuickstartDisclosure
        openaiBase={openaiBase}
        anthropicBase={anthropicBase}
        keyValue={keyValue}
        loading={loading}
      />
    </Section>
  );
}

/* ── Path chooser — the one decision a developer makes first ───────────────*/
function PathChooser() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="rounded-lg border border-accent/30 bg-accent/[0.04] p-3.5">
        <div className="flex items-center gap-2">
          <Plugs size={16} weight="bold" className="text-accent" />
          <span className="text-[13px] font-semibold text-foreground">Use the gateway</span>
        </div>
        <p className="mt-1.5 text-[12.5px] leading-snug text-muted">
          Calling an LLM API (OpenAI or Anthropic)? Change one base URL. No SDK, no code changes.
        </p>
        <p className="mt-1.5 text-[11.5px] text-faint">Use the base URL and key below.</p>
      </div>
      <div className="rounded-lg border border-border bg-card p-3.5">
        <div className="flex items-center gap-2">
          <Code size={16} weight="bold" className="text-foreground" />
          <span className="text-[13px] font-semibold text-foreground">Use the SDK</span>
        </div>
        <p className="mt-1.5 text-[12.5px] leading-snug text-muted">
          Wrapping custom tools or code (DB writes, shell, internal actions)? Use{" "}
          <code className="font-mono text-foreground">@accountability/core</code> to capture them in
          process.
        </p>
        <p className="mt-1.5 text-[11.5px] text-faint">
          See the{" "}
          <a href="/docs/sdk" className="text-accent outline-none hover:underline focus-visible:underline">
            SDK quickstart
          </a>
          .
        </p>
      </div>
    </div>
  );
}

/* ── API key — masked, with Reveal / Copy / Roll ───────────────────────────*/
function ApiKeyField({
  rawKey,
  prefix,
  loading,
  onRoll,
}: {
  rawKey: string | null;
  prefix: string | null;
  loading: boolean;
  onRoll: () => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const masked = prefix ? `${prefix}${"•".repeat(20)}` : "warg_sk_…";
  const shown = loading ? "provisioning…" : revealed && rawKey ? rawKey : masked;

  return (
    <div className="flex items-center gap-1 rounded-md border border-border bg-background p-1 pl-2.5">
      <code className="flex-1 truncate font-mono text-[12px]">{shown}</code>
      <IconBtn
        title={revealed ? "Hide" : "Reveal"}
        onClick={() => setRevealed((v) => !v)}
        disabled={!rawKey}
      >
        {revealed ? <EyeSlash size={14} /> : <Eye size={14} />}
      </IconBtn>
      <IconBtn
        title="Copy"
        onClick={async () => {
          if (!rawKey) return;
          try {
            await navigator.clipboard.writeText(rawKey);
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          } catch {}
        }}
        disabled={!rawKey}
      >
        {copied ? <Check size={14} weight="bold" /> : <Copy size={14} />}
      </IconBtn>
      <IconBtn title="Roll key (revokes the old one)" onClick={onRoll}>
        <ArrowsClockwise size={14} />
      </IconBtn>
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  title,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  disabled?: boolean;
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/* ── Quickstart disclosure (collapsed by default) ──────────────────────────*/
function QuickstartDisclosure({
  openaiBase,
  anthropicBase,
  keyValue,
  loading,
}: {
  openaiBase: string;
  anthropicBase: string;
  keyValue: string;
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Provider>("openai");

  return (
    <div className="flex flex-col gap-2 rounded-md border border-dashed border-border bg-background/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="inline-flex items-center gap-1.5 rounded text-[12.5px] font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <CaretRight
            size={14}
            weight="bold"
            className={cn(
              "text-muted transition-transform duration-200 ease-out motion-reduce:transition-none",
              open && "rotate-90",
            )}
          />
          Quickstart
        </button>
        <a
          href="/docs/quickstart"
          className="text-[11.5px] font-medium text-accent outline-none transition-opacity duration-150 hover:opacity-80"
        >
          Read the docs →
        </a>
      </div>

      {/* Smooth height + opacity expand (grid-rows trick; no transition:all). */}
      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="overflow-hidden">
          <div className="flex flex-col gap-2 pt-1">
            <div className="flex items-center gap-1">
              {(["openai", "anthropic", "n8n"] as Provider[]).map((p) => {
                const Logo = PROVIDER_LOGO[p];
                return (
                  <button
                    key={p}
                    onClick={() => setTab(p)}
                    className={cn(
                      "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium capitalize outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
                      tab === p
                        ? "bg-accent/10 text-accent"
                        : "text-muted hover:bg-foreground/5 hover:text-foreground",
                    )}
                  >
                    {Logo && <Logo size={13} className="shrink-0" />}
                    {p === "n8n" ? "n8n" : p}
                  </button>
                );
              })}
            </div>
            <p className="text-[12px] text-muted">
              {loading
                ? "Provisioning your workspace key…"
                : "Pre-filled with your real workspace key. One key serves any number of agents (set x-warg-agent-id per agent)."}
            </p>
            <CodeBlock code={snippetFor(tab, { openaiBase, anthropicBase, keyValue })} />
            <p className="text-[11.5px] text-muted">
              Code agents and non-LLM tool actions (DB writes, shell, custom tools) use the{" "}
              <span className="font-medium text-foreground">@accountability/core</span> SDK
              instead. Deeper in-process capture, same evidence chain.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Live "waiting for first request" indicator ────────────────────────────*/
function WaitingIndicator({ account }: { account: string }) {
  const [connected, setConnected] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/events?account_id=${encodeURIComponent(account)}&limit=10`,
          { cache: "no-store" },
        );
        const d = await res.json();
        const hasGateway = (d.events ?? []).some(
          (e: { metadata?: { gateway?: string } }) => e.metadata?.gateway,
        );
        if (hasGateway && !stopped) {
          setConnected(true);
          if (timer.current) clearInterval(timer.current);
        }
      } catch {}
    };
    void poll();
    timer.current = setInterval(poll, 4000);
    return () => {
      stopped = true;
      if (timer.current) clearInterval(timer.current);
    };
  }, [account]);

  return (
    <div
      className={cn(
        "flex items-center gap-2.5 rounded-md border px-3 py-2.5 transition-colors duration-300 ease-out",
        connected
          ? "border-verified/40 bg-verified/10"
          : "border-border bg-background",
      )}
    >
      <span className="relative flex h-2.5 w-2.5">
        {!connected && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-muted/40 motion-reduce:hidden" />
        )}
        <Circle
          size={10}
          weight="fill"
          className={cn(
            "transition-colors duration-300 ease-out",
            connected ? "text-verified" : "text-muted/40",
          )}
        />
      </span>
      <span
        className={cn(
          "text-[12.5px] font-medium transition-colors duration-300 ease-out",
          connected ? "text-verified" : "text-muted",
        )}
      >
        {connected ? "Connected. First gateway request received" : "Waiting for first request…"}
      </span>
    </div>
  );
}

/* ── Provider key (encrypted on save, shown masked) ────────────────────────*/
function ProviderKeyField({ account }: { account: string }) {
  const [provider, setProvider] = useState<"openai" | "anthropic">("openai");
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [configured, setConfigured] = useState<{ provider: string; updated_at: string }[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/provider-keys?account_id=${encodeURIComponent(account)}`,
        { cache: "no-store" },
      );
      const d = await res.json();
      setConfigured(d.providers ?? []);
    } catch {}
  }, [account]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!value.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/provider-keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: account, provider, key: value.trim() }),
      });
      if (res.ok) {
        setValue("");
        void load();
      }
    } finally {
      setSaving(false);
    }
  };

  const savedFor = (p: string) => configured.find((c) => c.provider === p);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[12px] font-medium text-foreground">Provider key</span>
      <p className="text-[12.5px] text-muted">
        Your OpenAI/Anthropic key. Encrypted at rest (AES-256-GCM) and never shown again.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value as "openai" | "anthropic")}
          className="h-9 rounded-md border border-border bg-background px-2 text-[13px] outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
        >
          <option value="openai">OpenAI</option>
          <option value="anthropic">Anthropic</option>
        </select>
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={provider === "openai" ? "sk-…" : "sk-ant-…"}
          className="h-9 flex-1 rounded-md border border-border bg-background px-2.5 font-mono text-[13px] outline-none placeholder:font-sans placeholder:text-muted focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
        />
        <button
          onClick={save}
          disabled={saving || !value.trim()}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent/90 focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
        >
          <Lock size={14} /> Save
        </button>
      </div>
      <div className="flex flex-col gap-1">
        {(["openai", "anthropic"] as const).map((p) => {
          const s = savedFor(p);
          return (
            <div key={p} className="flex items-center justify-between text-[12.5px]">
              <span className="capitalize text-muted">{p}</span>
              {s ? (
                <span className="inline-flex items-center gap-1.5 text-verified">
                  <Check size={14} weight="bold" />
                  <span className="font-mono text-foreground">saved ••••••••</span>
                  <span className="text-muted">· updated {new Date(s.updated_at).toLocaleDateString()}</span>
                </span>
              ) : (
                <span className="text-muted">not set</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Code block with copy ──────────────────────────────────────────────────*/
function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          } catch {}
        }}
        className="absolute right-2 top-2 inline-flex h-7 items-center gap-1.5 rounded-md bg-foreground/5 px-2 text-[12px] font-medium outline-none transition-colors duration-150 hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        {copied ? <Check size={14} weight="bold" /> : <Copy size={14} />}
        {copied ? "Copied" : "Copy"}
      </button>
      <pre className="overflow-x-auto rounded-md border border-border bg-background p-3 pr-20 font-mono text-[11.5px] leading-relaxed">
        {code}
      </pre>
    </div>
  );
}

function snippetFor(
  provider: Provider,
  ctx: { openaiBase: string; anthropicBase: string; keyValue: string },
): string {
  if (provider === "openai") {
    return `from openai import OpenAI

client = OpenAI(
    base_url="${ctx.openaiBase}",   # ← the only change
    api_key="${ctx.keyValue}",      # your Warg key
)

client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "hello"}],
    extra_headers={                  # identify agents (any number per key)
        "x-warg-agent-id": "support-bot",
        "x-warg-session-id": "sess-001",
    },
)`;
  }
  if (provider === "anthropic") {
    return `import anthropic

client = anthropic.Anthropic(
    base_url="${ctx.anthropicBase}",  # ← the only change
    api_key="${ctx.keyValue}",        # your Warg key
)

client.messages.create(
    model="claude-3-5-sonnet-latest",
    max_tokens=512,
    messages=[{"role": "user", "content": "hello"}],
    extra_headers={"x-warg-agent-id": "support-bot"},
)`;
  }
  // n8n
  return `n8n → OpenAI (or Anthropic) credential:

  Base URL : ${ctx.openaiBase}
  API Key  : ${ctx.keyValue}

Every call your n8n workflow makes now routes through Warg:
captured, verified, and policy-checked. No node changes needed.`;
}
