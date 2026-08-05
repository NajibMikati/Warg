"use client";

/*
 * LivePulse — the console's live wire (PRIMITIVES §library layer: Liveline).
 * A real-time event-rate line: Supabase INSERT fanout increments a counter,
 * a 2s ticker pushes it as the next point, and Liveline lerps the line toward
 * it at 60fps — the chart breathes instead of teleporting.
 *
 * Dressed DOWN to warg's tokens: accent line, no grid, no badge, no momentum
 * arrows, no scrub — this is ambient proof the wire is alive, not an analysis
 * surface (TrendChart owns analysis). `loading` renders Liveline's breathing
 * placeholder line — the canonical "listening…" state on the Connect page,
 * which morphs into the real line the moment the first event lands.
 */

import { useEffect, useRef, useState } from "react";
import { Liveline } from "liveline";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { cn } from "@/lib/utils";

interface Point {
  time: number;
  value: number;
}

const TICK_MS = 2000;

/** Resolve --accent ("91 91 214") to a hex literal — Liveline derives its whole
 *  palette from one CSS color string, and hex parses everywhere. */
function useAccentHex(): string {
  const [hex, setHex] = useState("#5b5bd6");
  useEffect(() => {
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    const parts = raw.split(/[\s,]+/).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every((n) => Number.isFinite(n))) {
      setHex(`#${parts.slice(0, 3).map((n) => n.toString(16).padStart(2, "0")).join("")}`);
    }
  }, []);
  return hex;
}

export function LivePulse({
  account,
  height = 56,
  windowSecs = 120,
  loading = false,
  emptyText = "No recent activity",
  className,
}: {
  account: string;
  height?: number;
  /** Visible time horizon in seconds. */
  windowSecs?: number;
  /** Force the breathing "listening" line (Connect's waiting state). */
  loading?: boolean;
  emptyText?: string;
  className?: string;
}) {
  const accent = useAccentHex();
  const [data, setData] = useState<Point[]>([]);
  const [value, setValue] = useState(0);
  const pending = useRef(0);
  const maxPoints = Math.ceil((windowSecs * 1000) / TICK_MS);

  // Seed from recent history so the line isn't born flat on a busy workspace.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/events?account_id=${encodeURIComponent(account)}&limit=200`,
          { cache: "no-store" },
        );
        const d = await res.json();
        const now = Date.now();
        const counts = new Array<number>(maxPoints).fill(0);
        for (const e of d.events ?? []) {
          const t = new Date(e.timestamp as string).getTime();
          const idx = Math.floor((now - t) / TICK_MS);
          if (idx >= 0 && idx < maxPoints) counts[maxPoints - 1 - idx] += 1;
        }
        if (!cancelled) {
          // Liveline timestamps are SECONDS (it computes now as Date.now()/1e3).
          setData(
            counts.map((v, i) => ({
              time: (now - (maxPoints - 1 - i) * TICK_MS) / 1000,
              value: v,
            })),
          );
          setValue(counts[maxPoints - 1] ?? 0);
        }
      } catch {
        /* stays empty; Liveline's empty state covers it */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [account, maxPoints]);

  // Live: realtime INSERTs accumulate, the ticker publishes them as points.
  useEffect(() => {
    const supabase = getBrowserSupabase();
    const channel = supabase
      ? supabase
          .channel(`live-pulse-${Math.random().toString(36).slice(2)}`)
          .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "events" },
            () => {
              pending.current += 1;
            },
          )
          .subscribe()
      : null;
    const id = setInterval(() => {
      const v = pending.current;
      pending.current = 0;
      setData((prev) => [...prev.slice(-(maxPoints - 1)), { time: Date.now() / 1000, value: v }]);
      setValue(v);
    }, TICK_MS);
    return () => {
      clearInterval(id);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [maxPoints]);

  return (
    <div style={{ height }} className={cn("w-full", className)} aria-hidden>
      <Liveline
        data={data}
        value={value}
        theme="light"
        color={accent}
        window={windowSecs}
        grid={false}
        badge={false}
        momentum={false}
        scrub={false}
        fill
        pulse
        lineWidth={1.5}
        loading={loading || data.length === 0}
        emptyText={emptyText}
        padding={{ top: 8, bottom: 8, left: 0, right: 8 }}
      />
    </div>
  );
}
