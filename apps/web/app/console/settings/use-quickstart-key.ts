"use client";

/*
 * useQuickstartKey — gives the Connect tab a real, copy-paste-ready API key with
 * zero clicks, while the server keeps storing only hashes.
 *
 * On first use for an account (nothing cached in this browser), it provisions a
 * "Quickstart key" via /api/keys and caches the RAW value in localStorage on the
 * operator's own machine. Subsequent visits reuse it. "Roll" mints a fresh key
 * and revokes the previous one (invalidating it). The server never stores or
 * returns a raw key except the one-time creation response.
 */

import { useCallback, useEffect, useRef, useState } from "react";

interface Cached {
  id: string;
  raw: string;
  prefix: string;
}

const cacheKey = (slug: string) => `warg.qskey.${slug}`;

export function useQuickstartKey(accountSlug: string) {
  const [data, setData] = useState<Cached | null>(null);
  const [loading, setLoading] = useState(true);
  const provisioningFor = useRef<string | null>(null);

  const provision = useCallback(async (): Promise<Cached | null> => {
    setLoading(true);
    try {
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: accountSlug, label: "Quickstart key" }),
      });
      const d = await res.json();
      if (res.ok && d.key?.raw) {
        const next: Cached = { id: d.key.id, raw: d.key.raw, prefix: d.key.key_prefix };
        try {
          localStorage.setItem(cacheKey(accountSlug), JSON.stringify(next));
        } catch {}
        setData(next);
        return next;
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, [accountSlug]);

  useEffect(() => {
    setData(null);
    try {
      const stored = localStorage.getItem(cacheKey(accountSlug));
      if (stored) {
        setData(JSON.parse(stored) as Cached);
        setLoading(false);
        return;
      }
    } catch {}
    // Provision exactly once per account per browser.
    if (provisioningFor.current === accountSlug) return;
    provisioningFor.current = accountSlug;
    void provision();
  }, [accountSlug, provision]);

  const roll = useCallback(async () => {
    const old = data;
    const next = await provision();
    if (next && old?.id) {
      void fetch(
        `/api/keys?id=${encodeURIComponent(old.id)}&account_id=${encodeURIComponent(accountSlug)}`,
        { method: "DELETE" },
      ).catch(() => {});
    }
  }, [data, provision, accountSlug]);

  return { rawKey: data?.raw ?? null, prefix: data?.prefix ?? null, loading, roll };
}
