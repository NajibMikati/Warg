"use client";

/*
 * AgentFilter — a typeahead/combobox over an account's agents, NOT a free-text
 * box. An account can run any number of agents, so we let the user search the
 * real set (sourced from /api/agents) and pick one to scope Events / Runs /
 * Approvals. Empty selection = all agents. Agent-count-agnostic by design.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ChevronsUpDown, Search, Check, Bot } from "lucide-react";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

export function AgentFilter({
  value,
  onChange,
  account = CONSOLE_ACCOUNT,
}: {
  value: string;
  onChange: (agentId: string) => void;
  account?: string;
}) {
  const reduce = useReducedMotion();
  const [agents, setAgents] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    fetch(`/api/agents?account_id=${encodeURIComponent(account)}`, {
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((d: { agents?: { agent_id: string }[] }) =>
        setAgents((d.agents ?? []).map((a) => a.agent_id)),
      )
      .catch(() => {});
  }, [account]);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh the option set whenever the menu opens (new agents may have appeared).
  useEffect(() => {
    if (open) load();
  }, [open, load]);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle
      ? agents.filter((a) => a.toLowerCase().includes(needle))
      : agents;
  }, [agents, q]);

  const pick = (agentId: string) => {
    onChange(agentId);
    setOpen(false);
    setQ("");
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          "flex h-[26px] items-center gap-1.5 rounded-md border bg-card pl-2 pr-1.5 text-[12px] outline-none transition-colors duration-150 active:scale-[0.98] motion-reduce:active:scale-100",
          value
            ? "border-border-strong text-foreground"
            : "border-border text-muted hover:border-border-strong",
        )}
      >
        <Bot className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
        <span className="max-w-[140px] truncate font-mono text-[12px]">
          {value || "All agents"}
        </span>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-70" strokeWidth={2} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            style={{ transformOrigin: "top left" }}
            className="absolute left-0 top-[30px] z-40 w-60 overflow-hidden rounded-md border border-border bg-card shadow-[0_8px_28px_-6px_rgba(0,0,0,0.18)]"
            role="listbox"
          >
            <div className="flex items-center gap-1.5 border-b border-border px-2.5 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-muted" strokeWidth={2} />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search agents…"
                className="h-5 w-full bg-transparent text-[12.5px] outline-none placeholder:text-muted"
              />
            </div>
            <div className="max-h-64 overflow-auto py-1">
              <Option label="All agents" mono={false} selected={!value} onClick={() => pick("")} />
              {filtered.length === 0 ? (
                <div className="px-3 py-3 text-center text-[12px] text-muted">
                  {agents.length === 0 ? "No agents yet" : "No match"}
                </div>
              ) : (
                filtered.map((a) => (
                  <Option
                    key={a}
                    label={a}
                    mono
                    selected={a === value}
                    onClick={() => pick(a)}
                  />
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Option({
  label,
  mono,
  selected,
  onClick,
}: {
  label: string;
  mono: boolean;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[12.5px] outline-none transition-colors duration-100",
        selected
          ? "bg-accent/[0.08] text-accent"
          : "text-foreground [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.04]",
        mono && "font-mono text-[12px]",
      )}
    >
      <span className="flex-1 truncate">{label}</span>
      {selected && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />}
    </button>
  );
}
