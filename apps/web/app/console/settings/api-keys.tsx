"use client";

/*
 * API KEYS — keys are auto-provisioned (never an empty "generate" state). The
 * server stores only a SHA-256 hash + short prefix, so existing keys are shown
 * masked; a freshly created or ROLLED key is revealed exactly once in a callout.
 * "Roll" mints a new key and revokes the old one (invalidating it).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Trash2, Check, Copy, RefreshCw, KeyRound, TriangleAlert } from "lucide-react";
import { Section } from "./ui";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

interface Account {
  id: string;
  slug: string;
  name: string;
}

interface ApiKey {
  id: string;
  key_prefix: string;
  label: string | null;
  created_at: string;
  last_used_at: string | null;
  revoked: boolean;
}

export function ApiKeysSection() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [account, setAccount] = useState<string>(CONSOLE_ACCOUNT);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState<{ raw: string; label: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const healingFor = useRef<string | null>(null);

  useEffect(() => {
    fetch("/api/accounts", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setAccounts(d.accounts ?? []))
      .catch(() => {});
  }, []);

  const create = useCallback(
    async (lbl: string): Promise<{ id: string; raw: string } | null> => {
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: account, label: lbl || undefined }),
      });
      const d = await res.json();
      return res.ok && d.key?.raw ? { id: d.key.id, raw: d.key.raw } : null;
    },
    [account],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/keys?account_id=${encodeURIComponent(account)}`, {
        cache: "no-store",
      });
      const d = await res.json();
      const list: ApiKey[] = d.keys ?? [];
      setKeys(list);
      // Self-heal: an account should never sit at an empty "generate" state.
      const active = list.filter((k) => !k.revoked);
      if (active.length === 0 && healingFor.current !== account) {
        healingFor.current = account;
        const made = await create("Default key");
        if (made) {
          setRevealed({ raw: made.raw, label: "Default key" });
          const r2 = await fetch(`/api/keys?account_id=${encodeURIComponent(account)}`, {
            cache: "no-store",
          });
          setKeys((await r2.json()).keys ?? []);
        }
      }
    } catch {
      setKeys([]);
    } finally {
      setLoading(false);
    }
  }, [account, create]);

  useEffect(() => {
    void load();
  }, [load]);

  const onCreate = async () => {
    setBusy(true);
    try {
      const made = await create(label.trim());
      if (made) {
        setRevealed({ raw: made.raw, label: label.trim() || "API key" });
        setLabel("");
        void load();
      }
    } finally {
      setBusy(false);
    }
  };

  const roll = async (key: ApiKey) => {
    setBusy(true);
    try {
      const made = await create(key.label ?? "API key");
      if (made) {
        setRevealed({ raw: made.raw, label: key.label ?? "API key" });
        await fetch(
          `/api/keys?id=${encodeURIComponent(key.id)}&account_id=${encodeURIComponent(account)}`,
          { method: "DELETE" },
        );
        void load();
      }
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: string) => {
    setBusy(true);
    try {
      await fetch(`/api/keys?id=${encodeURIComponent(id)}&account_id=${encodeURIComponent(account)}`, {
        method: "DELETE",
      });
      void load();
    } finally {
      setBusy(false);
    }
  };

  const activeKeys = keys.filter((k) => !k.revoked);

  return (
    <Section
      title="API keys"
      description="Keys authenticate your agents and attribute every action to this account."
    >
      {/* Account + create */}
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-wide text-muted">Account</span>
          <select
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            className="h-9 rounded-md border border-border bg-background px-2 text-[13px] outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
          >
            {accounts.length === 0 && <option value={account}>{account}</option>}
            {accounts.map((a) => (
              <option key={a.id} value={a.slug}>
                {a.name} ({a.slug})
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-wide text-muted">Label (optional)</span>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Production agents"
            className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-[13px] outline-none placeholder:text-muted focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
          />
        </div>
        <button
          onClick={onCreate}
          disabled={busy}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-medium text-white outline-none transition-[opacity,transform] duration-150 ease-out hover:opacity-90 active:scale-[0.97] disabled:opacity-50 motion-reduce:active:scale-100"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} /> New key
        </button>
      </div>

      {/* One-time reveal */}
      {revealed && (
        <div className="rounded-md border border-accent/30 bg-accent/[0.06] p-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-accent">
            <TriangleAlert className="h-4 w-4" strokeWidth={2} />
            Copy “{revealed.label}” now — it won&apos;t be shown again.
          </div>
          <div className="flex items-center gap-2 rounded-md border border-border bg-background p-1 pl-2.5">
            <code className="flex-1 truncate font-mono text-[12px]">{revealed.raw}</code>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(revealed.raw);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1400);
                } catch {}
              }}
              className="inline-flex h-7 items-center gap-1.5 rounded-md bg-foreground/5 px-2 text-[12px] font-medium outline-none transition-colors hover:bg-foreground/10"
            >
              {copied ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : <Copy className="h-3.5 w-3.5" strokeWidth={2} />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}

      {/* Key list */}
      <div className="flex flex-col">
        {loading && activeKeys.length === 0 ? (
          <div className="py-3 text-[13px] text-muted">Loading…</div>
        ) : activeKeys.length === 0 ? (
          <div className="flex items-center gap-2 py-3 text-[13px] text-muted">
            <KeyRound className="h-4 w-4" strokeWidth={1.75} /> Provisioning your key…
          </div>
        ) : (
          activeKeys.map((k) => (
            <div
              key={k.id}
              className="flex items-center justify-between gap-3 border-t border-border py-2.5 first:border-t-0"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <code className="font-mono text-[12.5px]">{k.key_prefix}••••••••••••</code>
                  {k.label && <span className="truncate text-[12.5px] text-muted">{k.label}</span>}
                </div>
                <div className="mt-0.5 text-[11.5px] text-muted">
                  {k.last_used_at
                    ? `Last used ${new Date(k.last_used_at).toLocaleString()}`
                    : "Never used"}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  onClick={() => roll(k)}
                  disabled={busy}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-[12px] text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground active:scale-[0.97] disabled:opacity-50 motion-reduce:active:scale-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} /> Roll
                </button>
                <button
                  onClick={() => revoke(k.id)}
                  disabled={busy}
                  aria-label="Revoke key"
                  className={cn(
                    "grid h-8 w-8 place-items-center rounded-md text-muted outline-none transition-colors duration-150",
                    "hover:bg-tampered/10 hover:text-tampered disabled:opacity-50",
                  )}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <p className="text-[11.5px] text-muted">
        Keys are stored hashed — only the prefix is shown. Lost a key? Roll it to mint a
        new one.
      </p>
    </Section>
  );
}
