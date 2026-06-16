"use client";

/*
 * Connect building blocks — the reusable pieces the Gateway stepper assembles:
 * a masked API key field (reveal / copy / roll), the provider-key field
 * (encrypted on save, shown masked), a live "waiting for first request"
 * indicator, and the provider-tabbed code snippets.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, ArrowsClockwise, Lock, Circle, Eye, EyeSlash } from "@phosphor-icons/react";
import { SiAnthropic, SiN8n } from "@icons-pack/react-simple-icons";
import { cn } from "@/lib/utils";

export type Provider = "openai" | "anthropic" | "n8n";

/* Brand marks via Simple Icons. OpenAI was delisted from Simple Icons for
 * trademark reasons, so it falls back to its text label. */
export const PROVIDER_LOGO: Partial<
  Record<Provider, React.ComponentType<{ size?: number; className?: string }>>
> = {
  anthropic: SiAnthropic as React.ComponentType<{ size?: number; className?: string }>,
  n8n: SiN8n as React.ComponentType<{ size?: number; className?: string }>,
};

/* ── API key — masked, with Reveal / Copy / Roll ───────────────────────────*/
export function ApiKeyField({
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
    <div className="flex items-center gap-1 rounded-md border border-border bg-inset p-1 pl-2.5">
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
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/* ── Live "waiting for first request" indicator ────────────────────────────*/
export function WaitingIndicator({ account }: { account: string }) {
  const [connected, setConnected] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/events?account_id=${encodeURIComponent(account)}&limit=10`, {
          cache: "no-store",
        });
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
        connected ? "border-verified/40 bg-verified/10" : "border-border bg-inset",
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
export function ProviderKeyField({ account }: { account: string }) {
  const [provider, setProvider] = useState<"openai" | "anthropic">("openai");
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [configured, setConfigured] = useState<{ provider: string; updated_at: string }[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/provider-keys?account_id=${encodeURIComponent(account)}`, {
        cache: "no-store",
      });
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
      <p className="text-[12.5px] text-muted">
        Your OpenAI/Anthropic key. Encrypted at rest (AES-256-GCM) and never shown again.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value as "openai" | "anthropic")}
          aria-label="Provider"
          className="h-9 rounded-md border border-border bg-inset px-2 text-[13px] outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
        >
          <option value="openai">OpenAI</option>
          <option value="anthropic">Anthropic</option>
        </select>
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={provider === "openai" ? "sk-…" : "sk-ant-…"}
          aria-label="Provider API key"
          className="h-9 flex-1 rounded-md border border-border bg-inset px-2.5 font-mono text-[13px] outline-none placeholder:font-sans placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
        />
        <button
          type="button"
          onClick={save}
          disabled={saving || !value.trim()}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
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
                  <span className="text-muted">
                    · updated {new Date(s.updated_at).toLocaleDateString()}
                  </span>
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

export function snippetFor(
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
  return `n8n → OpenAI (or Anthropic) credential:

  Base URL : ${ctx.openaiBase}
  API Key  : ${ctx.keyValue}

Every call your n8n workflow makes now routes through Warg:
captured, verified, and policy-checked. No node changes needed.`;
}
