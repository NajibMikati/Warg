"use client";

/*
 * API KEYS — create / list / revoke per account. The raw key is shown exactly
 * once, right after creation; afterwards only its prefix is visible. Scoping is
 * by account: a key can send events for any number of agents under that account.
 */

import { useCallback, useEffect, useState } from "react";
import { KeyRound, Plus, Trash2, Check, Copy, TriangleAlert } from "lucide-react";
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
  const [account, setAccount] = useState<string>("default");
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [label, setLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/accounts", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setAccounts(d.accounts ?? []))
      .catch(() => {});
  }, []);

  const loadKeys = useCallback(() => {
    fetch(`/api/keys?account_id=${encodeURIComponent(account)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setKeys(d.keys ?? []))
      .catch(() => setKeys([]));
  }, [account]);

  useEffect(loadKeys, [loadKeys]);

  const create = async () => {
    setCreating(true);
    setRevealed(null);
    try {
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: account, label: label.trim() || undefined }),
      });
      const data = await res.json();
      if (res.ok && data.key?.raw) {
        setRevealed(data.key.raw);
        setLabel("");
        loadKeys();
      }
    } finally {
      setCreating(false);
    }
  };

  const revoke = async (id: string) => {
    await fetch(`/api/keys?id=${encodeURIComponent(id)}&account_id=${encodeURIComponent(account)}`, {
      method: "DELETE",
    });
    loadKeys();
  };

  return (
    <section>
      <div className="mb-3">
        <h2 className="text-[15px] font-semibold tracking-tight">API keys</h2>
        <p className="mt-0.5 text-[12.5px] text-muted">
          Keys authenticate your agents and attribute every action to this account.
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
        {/* Account + create */}
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted">Account</span>
            <select
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              className="h-9 rounded-md border border-border bg-background px-2 text-[13px] outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
            >
              {accounts.length === 0 && <option value="default">default</option>}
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
            onClick={create}
            disabled={creating}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-medium text-white outline-none transition-[opacity,transform] duration-150 ease-out hover:opacity-90 active:scale-[0.97] disabled:opacity-50 motion-reduce:active:scale-100"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} /> {creating ? "Generating…" : "Create key"}
          </button>
        </div>

        {/* One-time reveal */}
        {revealed && (
          <div className="rounded-md border border-blocked/30 bg-blocked/[0.08] p-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-blocked">
              <TriangleAlert className="h-4 w-4" strokeWidth={2} />
              Copy your key now — it won&apos;t be shown again.
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border bg-background p-1 pl-2.5">
              <code className="flex-1 truncate font-mono text-[12px]">{revealed}</code>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(revealed);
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
          {keys.length === 0 ? (
            <div className="flex items-center gap-2 py-3 text-[13px] text-muted">
              <KeyRound className="h-4 w-4" strokeWidth={1.75} /> No keys yet for this account.
            </div>
          ) : (
            keys.map((k) => (
              <div
                key={k.id}
                className="flex items-center justify-between gap-3 border-t border-border py-2.5 first:border-t-0"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <code className="font-mono text-[12.5px]">{k.key_prefix}…</code>
                    {k.label && <span className="truncate text-[12.5px] text-muted">{k.label}</span>}
                    {k.revoked && (
                      <span className="rounded bg-tampered/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-tampered">
                        Revoked
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-muted">
                    {k.last_used_at
                      ? `Last used ${new Date(k.last_used_at).toLocaleString()}`
                      : "Never used"}
                  </div>
                </div>
                {!k.revoked && (
                  <button
                    onClick={() => revoke(k.id)}
                    className={cn(
                      "grid h-8 w-8 place-items-center rounded-md text-muted outline-none transition-colors duration-150",
                      "hover:bg-tampered/10 hover:text-tampered",
                    )}
                    aria-label="Revoke key"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={2} />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
