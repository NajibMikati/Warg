"use client";

import { useState } from "react";
import { Check, Copy, RefreshCw } from "lucide-react";
import { Section, Row } from "../ui";
import { CopyField } from "../copy";
import { useQuickstartKey } from "../use-quickstart-key";

export function ConnectQuickstart({
  endpoint,
  account,
}: {
  endpoint: string;
  account: string;
}) {
  const { rawKey, prefix, loading, roll } = useQuickstartKey(account);
  const [copied, setCopied] = useState(false);
  const [rolling, setRolling] = useState(false);

  // Auto-filled with the account's real key once provisioned (copy-paste ready).
  const keyValue = rawKey ?? (prefix ? `${prefix}••••••••••••••••` : "warg_sk_…");
  const snippet = `import { track } from "@accountability/core";

const tracked = track(agent, {
  agentId: "support-agent",
  sessionId: crypto.randomUUID(),
  authority: "user:you@company.com",
  endpoint: "${endpoint}",
  apiKey: "${keyValue}",
});`;

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {}
  };

  const doRoll = async () => {
    setRolling(true);
    try {
      await roll();
    } finally {
      setRolling(false);
    }
  };

  return (
    <Section
      title="Connect"
      description="Wrap your agent once — every action it takes is captured, chained, and verifiable."
    >
      <Row label="Ingest endpoint">
        <CopyField value={endpoint} />
      </Row>

      <div className="h-px bg-border" />

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-foreground">Quickstart</span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={doRoll}
              disabled={rolling}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border px-2 text-[12px] text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground active:scale-[0.97] disabled:opacity-50 motion-reduce:active:scale-100"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${rolling ? "animate-spin" : ""}`} strokeWidth={2} />
              Roll key
            </button>
            <button
              onClick={copyAll}
              className="inline-flex h-7 items-center gap-1.5 rounded-md bg-foreground/5 px-2 text-[12px] font-medium outline-none transition-colors duration-150 hover:bg-foreground/10 active:scale-[0.97] motion-reduce:active:scale-100"
            >
              {copied ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : <Copy className="h-3.5 w-3.5" strokeWidth={2} />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
        <p className="text-[12.5px] text-muted">
          {loading
            ? "Provisioning your workspace key…"
            : "This snippet is pre-filled with your workspace key — copy it straight into your agent."}
        </p>
        <pre className="mt-1 overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-[11.5px] leading-relaxed">
          {snippet}
        </pre>
        <p className="text-[11.5px] text-muted">
          Keep this key secret. Rolling it issues a new key and immediately invalidates the old one.
        </p>
      </div>

      <div className="rounded-md border border-dashed border-border bg-background px-3 py-2.5 text-[12px] text-muted">
        A managed <span className="font-medium text-foreground">gateway</span> (route your
        agents through Warg with zero SDK changes) is coming soon.
      </div>
    </Section>
  );
}
