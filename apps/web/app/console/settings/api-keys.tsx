"use client";

/*
 * API KEYS, keys are auto-provisioned (never an empty "generate" state). The
 * server stores only a SHA-256 hash + short prefix, so existing keys are shown
 * masked; a freshly created or ROLLED key is revealed exactly once in a callout.
 * "Roll" mints a new key and revokes the old one (invalidating it).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Trash, ArrowsClockwise } from "@phosphor-icons/react";
import {
  PageHeader,
  ScaffoldContainer,
  ScaffoldSection,
  SettingsCard,
  Row,
  CardFooter,
  StateRow,
  QuietButton,
  EmptyState,
  CodeBlock,
  Stagger,
} from "./ui";
import { Skeleton } from "@/components/ui/skeleton";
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
  const unusedKeys = activeKeys.filter((k) => !k.last_used_at);

  // Revoke every key that has never authenticated a request. If they are ALL
  // unused, keep one so the account never drops to an empty "generate" state
  // (the self-heal would otherwise mint + reveal a fresh key).
  const clearUnused = async () => {
    const toRevoke =
      unusedKeys.length === activeKeys.length ? unusedKeys.slice(1) : unusedKeys;
    if (toRevoke.length === 0) return;
    setBusy(true);
    try {
      for (const k of toRevoke) {
        await fetch(
          `/api/keys?id=${encodeURIComponent(k.id)}&account_id=${encodeURIComponent(account)}`,
          { method: "DELETE" },
        );
      }
      void load();
    } finally {
      setBusy(false);
    }
  };
  const canClearUnused =
    (unusedKeys.length === activeKeys.length ? unusedKeys.length - 1 : unusedKeys.length) > 0;

  return (
    <ScaffoldContainer>
      <PageHeader
        title="API keys"
        description="Keys authenticate your agents and attribute every action to this account."
      />

      {revealed && (
        <ScaffoldSection
          title="New key"
          description={`Copy this now, it won’t be shown again. Keys are stored hashed; only the prefix is kept.`}
        >
          <CodeBlock label={revealed.label} code={revealed.raw} />
        </ScaffoldSection>
      )}

      <ScaffoldSection
        title="Create a key"
        description="One key serves any number of agents. Roll to rotate, revoke to invalidate."
      >
        <SettingsCard
          footer={
            <CardFooter helper="A new key is revealed once on creation.">
              <button
                type="button"
                onClick={onCreate}
                disabled={busy}
                className="ui-press inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[13px] font-medium text-white outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
              >
                <Plus size={14} weight="bold" /> New key
              </button>
            </CardFooter>
          }
        >
        <Row label="Account">
          <select
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            aria-label="Account"
            className="h-9 rounded-lg border border-border bg-background px-2 text-[13px] outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
          >
            {accounts.length === 0 && <option value={account}>{account}</option>}
            {accounts.map((a) => (
              <option key={a.id} value={a.slug}>
                {a.name} ({a.slug})
              </option>
            ))}
          </select>
        </Row>
        <Row label="Label">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Production agents"
            aria-label="Key label"
            className="h-9 w-full max-w-xs rounded-lg border border-border bg-background px-2.5 text-[13px] outline-none placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
          />
        </Row>
        </SettingsCard>
      </ScaffoldSection>

      <ScaffoldSection title="Active keys" description="Keys with write access to this account. Roll to rotate or revoke to invalidate.">
        <SettingsCard
          mode="list"
          footer={
            canClearUnused ? (
              <CardFooter helper="Revoke keys that have never authenticated a request.">
                <QuietButton onClick={clearUnused} disabled={busy}>
                  <Trash size={13} className="mr-1.5" /> Clear unused
                </QuietButton>
              </CardFooter>
            ) : undefined
          }
        >
        {loading && activeKeys.length === 0 ? (
          <KeyRowSkeleton />
        ) : activeKeys.length === 0 ? (
          <EmptyState>
            <p className="text-[13px] text-muted">No active keys. Create one above.</p>
          </EmptyState>
        ) : (
          activeKeys.map((k, i) => (
            <Stagger key={k.id} index={i}>
              <StateRow
                name={`${k.key_prefix}••••••••••••`}
                meta={
                  k.last_used_at
                    ? `${k.label ? `${k.label} · ` : ""}last used ${new Date(k.last_used_at).toLocaleString()}`
                    : `${k.label ? `${k.label} · ` : ""}never used`
                }
                trailing={
                  <>
                    <QuietButton onClick={() => roll(k)} disabled={busy}>
                      <ArrowsClockwise size={13} className="mr-1.5" /> Roll
                    </QuietButton>
                    <button
                      type="button"
                      onClick={() => revoke(k.id)}
                      disabled={busy}
                      aria-label="Revoke key"
                      className={cn(
                        "ui-tap grid h-7 w-7 place-items-center rounded-lg text-muted outline-none",
                        "[@media(hover:hover)and(pointer:fine)]:hover:bg-tampered/10 [@media(hover:hover)and(pointer:fine)]:hover:text-tampered focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50",
                      )}
                    >
                      <Trash size={15} />
                    </button>
                  </>
                }
              />
            </Stagger>
          ))
        )}
        </SettingsCard>
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}

/* Loading state that matches the active-key row layout exactly (same 44px height,
 * same columns) so real data swaps in with zero layout shift. */
function KeyRowSkeleton() {
  return (
    <>
      {Array.from({ length: 2 }).map((_, i) => (
        <div key={i} className="flex h-11 items-center gap-3 px-3.5">
          <div className="min-w-0 flex-1">
            <Skeleton className="h-3.5 w-44" />
            <Skeleton className="mt-1 h-2.5 w-28" />
          </div>
          <Skeleton className="h-7 w-16 rounded-lg" />
          <Skeleton className="h-7 w-7 rounded-lg" />
        </div>
      ))}
    </>
  );
}
