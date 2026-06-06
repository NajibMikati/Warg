"use client";

/*
 * SETTINGS — customer-facing. Four sections (General, Connection, Security,
 * Appearance) in a single centered column. No deployment mechanics, env-var
 * names, or storage-backend details leak into the copy.
 */

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun, ShieldCheck, ShieldAlert } from "lucide-react";
import { CopyField } from "./copy";
import { ApiKeysSection } from "./api-keys";
import { cn } from "@/lib/utils";

const NAME_KEY = "warg.workspace.name";
const DEFAULT_NAME = "Northwind Trading Co.";

export function SettingsView({
  endpoint,
  secretRequired,
}: {
  endpoint: string;
  secretRequired: boolean;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-8 px-6 py-10">
      <header>
        <h1 className="text-[20px] font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-[13px] text-muted">
          Manage your workspace, connect agents, and tune the console.
        </p>
      </header>

      <GeneralSection />
      <ConnectionSection endpoint={endpoint} secretRequired={secretRequired} />
      <ApiKeysSection />
      <SecuritySection secretRequired={secretRequired} />
      <AppearanceSection />
    </div>
  );
}

/* ── General ─────────────────────────────────────────────────────── */
function GeneralSection() {
  const [name, setName] = useState(DEFAULT_NAME);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(NAME_KEY);
      if (stored) setName(stored);
    } catch {}
  }, []);

  const save = (v: string) => {
    setName(v);
    try {
      localStorage.setItem(NAME_KEY, v);
    } catch {}
  };

  return (
    <Section title="General" description="Your workspace identity and environment.">
      <Row label="Workspace name">
        <input
          value={name}
          onChange={(e) => save(e.target.value)}
          className="h-9 w-full max-w-xs rounded-md border border-border bg-background px-2.5 text-[13px] outline-none transition-colors duration-150 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
        />
      </Row>
      <Divider />
      <Row label="Environment">
        <div className="flex items-center gap-2">
          <span className="rounded bg-foreground/[0.07] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
            Demo
          </span>
          <span className="rounded border border-verified/40 bg-verified/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-verified">
            Production
          </span>
        </div>
      </Row>
    </Section>
  );
}

/* ── Connection ──────────────────────────────────────────────────── */
function ConnectionSection({
  endpoint,
  secretRequired,
}: {
  endpoint: string;
  secretRequired: boolean;
}) {
  const snippet = `import { track } from "@accountability/core";

const tracked = track(agent, {
  agentId: "support-agent",
  sessionId: crypto.randomUUID(),
  authority: "user:you@company.com",
  endpoint: "${endpoint}",${secretRequired ? `\n  secret: "<your API key>",` : ""}
});`;

  return (
    <Section
      title="Connection"
      description="Connect your agents to start capturing verifiable evidence."
    >
      <Row label="Ingest endpoint">
        <CopyField value={endpoint} />
      </Row>
      <Divider />
      <div className="flex flex-col gap-2">
        <span className="text-[12px] font-medium text-foreground">Quickstart</span>
        <p className="text-[12.5px] text-muted">
          Wrap your agent once — every action it takes is captured and chained.
        </p>
        <pre className="mt-1 overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-[11.5px] leading-relaxed">
          {snippet}
        </pre>
      </div>
    </Section>
  );
}

/* ── Security ────────────────────────────────────────────────────── */
function SecuritySection({ secretRequired }: { secretRequired: boolean }) {
  return (
    <Section title="Security" description="Control who can send evidence to your workspace.">
      <div className="flex items-start gap-3 rounded-md border border-border bg-background p-3">
        {secretRequired ? (
          <ShieldCheck className="mt-0.5 h-[18px] w-[18px] shrink-0 text-verified" strokeWidth={2} />
        ) : (
          <ShieldAlert className="mt-0.5 h-[18px] w-[18px] shrink-0 text-blocked" strokeWidth={2} />
        )}
        <div className="min-w-0">
          <p className="text-[13px] font-medium">
            {secretRequired ? "API key required" : "No API key required (open ingest)"}
          </p>
          <p className="mt-0.5 text-[12.5px] text-muted">
            {secretRequired
              ? "Agents must present a workspace API key to send evidence."
              : "Any agent with the endpoint can send evidence. Enable key-based access to restrict it."}
          </p>
        </div>
      </div>

      <Divider />

      <Row label="Require an API key">
        <div className="flex flex-col items-end gap-1">
          <Switch checked={secretRequired} disabled />
          <span className="text-[11.5px] text-muted">Managed by your workspace owner</span>
        </div>
      </Row>

      <p className="mt-1 text-[12px] text-muted">
        Every action is sealed with a tamper-evident hash chain and verified on ingest —
        regardless of key settings.
      </p>
    </Section>
  );
}

/* ── Appearance ──────────────────────────────────────────────────── */
function AppearanceSection() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  return (
    <Section title="Appearance" description="Choose how the console looks.">
      <Row label="Theme">
        <button
          type="button"
          onClick={() => setTheme(dark ? "light" : "dark")}
          className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-[13px] outline-none transition-colors duration-150 hover:bg-foreground/5 active:scale-[0.98] motion-reduce:active:scale-100"
        >
          {dark ? <Sun className="h-4 w-4" strokeWidth={2} /> : <Moon className="h-4 w-4" strokeWidth={2} />}
          {dark ? "Switch to light" : "Switch to dark"}
        </button>
      </Row>
    </Section>
  );
}

/* ── Primitives ──────────────────────────────────────────────────── */
function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-3">
        <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
        {description && <p className="mt-0.5 text-[12.5px] text-muted">{description}</p>}
      </div>
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
        {children}
      </div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-[13px] font-medium">{label}</span>
      <div className="flex justify-end">{children}</div>
    </div>
  );
}

function Divider() {
  return <div className="h-px bg-border" />;
}

function Switch({ checked, disabled }: { checked: boolean; disabled?: boolean }) {
  return (
    <span
      role="switch"
      aria-checked={checked}
      className={cn(
        "relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150",
        checked ? "bg-accent" : "bg-foreground/15",
        disabled && "opacity-60",
      )}
    >
      <span
        className={cn(
          "inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-150",
          checked ? "translate-x-[18px]" : "translate-x-0.5",
        )}
      />
    </span>
  );
}
