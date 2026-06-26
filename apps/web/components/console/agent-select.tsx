"use client";

/*
 * AgentSelect — the agent filter as a composition of the locked selector primitives
 * (Select → MenuPopover → Menu). An account can run any number of agents, so the menu
 * is search-first over the real set (sourced from /api/agents); empty selection = all
 * agents. This is the Pill→Menu form of the old hand-rolled AgentFilter combobox;
 * Events/Runs can adopt it when they're recomposed.
 */

import { useCallback, useEffect, useState } from "react";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { Select } from "./select";
import { MenuItem } from "./menu";

export function AgentSelect({
  value,
  onChange,
  account = CONSOLE_ACCOUNT,
}: {
  /** Selected agent_id; "" = all agents. */
  value: string;
  onChange: (agentId: string) => void;
  account?: string;
}) {
  const [agents, setAgents] = useState<string[]>([]);

  const load = useCallback(() => {
    fetch(`/api/agents?account_id=${encodeURIComponent(account)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { agents?: { agent_id: string }[] }) =>
        setAgents((d.agents ?? []).map((a) => a.agent_id)),
      )
      .catch(() => {});
  }, [account]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Select
      label="Agent"
      value={value || "All agents"}
      align="end"
      className="h-7 rounded-full bg-transparent px-3 text-[12.5px]"
    >
      <MenuItem
        label="All agents"
        value="all agents"
        trailing={{ kind: "check", selected: !value }}
        onSelect={() => onChange("")}
      />
      {agents.map((a) => (
        <MenuItem
          key={a}
          label={a}
          trailing={{ kind: "check", selected: a === value }}
          onSelect={() => onChange(a)}
          className="font-mono text-[12px]"
        />
      ))}
    </Select>
  );
}
