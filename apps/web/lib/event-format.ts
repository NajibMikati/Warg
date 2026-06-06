/*
 * Shared, framework-free formatting helpers for events. Kept out of page.tsx so
 * both the Events grid and the Run timeline can use them without a circular
 * import. Pure functions only.
 */

import type { AgentEvent } from "@/app/console/types";

export function fmtTime(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function fmtClock(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Human duration between two ISO timestamps, e.g. "1.4s", "2m 03s", "—". */
export function fmtDuration(startIso: string, endIso: string): string {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)}s`;
  const m = Math.floor(s / 60);
  const rem = Math.round(s % 60);
  return `${m}m ${String(rem).padStart(2, "0")}s`;
}

export function summarize(e: AgentEvent): string {
  if (e.action_type === "llm_completion") {
    return e.reasoning?.trim() ? truncate(e.reasoning.trim(), 96) : "model decision";
  }
  const target = e.tool_name ?? "action";
  const bits = Object.entries(e.inputs ?? {})
    .filter(([k]) => k !== "account_id")
    .slice(0, 2)
    .map(([k, v]) => `${k}=${short(v)}`)
    .join(", ");
  return bits ? `${target}(${truncate(bits, 76)})` : target;
}

export function short(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "object") return Array.isArray(v) ? `[${v.length}]` : "{…}";
  return truncate(String(v), 30);
}

export function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
