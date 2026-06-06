/*
 * SETTINGS — live ingest endpoint + how to wire an agent, plus the theme toggle.
 * Server component: reads request host and booleans of server env only (never
 * exposes secret values — only whether a secret gate is configured).
 */

import { headers } from "next/headers";
import { CopyField } from "./copy";
import { ThemeToggle } from "@/components/theme-toggle";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const h = headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = `${proto}://${host}`;
  const endpoint = `${origin}/api/events`;

  const secretRequired = !!process.env.INGEST_SECRET;
  const supabaseConfigured = !!(
    process.env.SUPABASE_URL &&
    (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY)
  );

  const snippet = `import { track, PolicyBlockedError } from "@accountability/core";

const t = track(agent, {
  agentId: "my-agent",
  sessionId: crypto.randomUUID(),
  authority: "user:me@example.com",
  endpoint: "${endpoint}",${secretRequired ? `\n  secret: process.env.INGEST_SECRET,` : ""}
});`;

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-5 px-6 py-8">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">General settings</h1>
          <p className="text-[13px] text-muted">Connect your agents to this backend</p>
        </div>
        <ThemeToggle />
      </header>

      <div className="grid gap-4">
        <Card title="Appearance">
          <p className="text-[13px] text-muted">
            Light is the default. Toggle dark mode from the button below or in the left
            rail — both themes are tuned for long sessions.
          </p>
          <div className="mt-3">
            <ThemeToggle />
          </div>
        </Card>

        <Card title="Ingest endpoint">
          <p className="mb-3 text-[13px] text-muted">
            Point the SDK here (or set{" "}
            <code className="font-mono text-foreground">ACCOUNTABILITY_API_URL</code>).
          </p>
          <CopyField value={endpoint} />
          <p className="mt-3 text-[13px] text-muted">
            Policies endpoint:{" "}
            <code className="font-mono text-foreground">{origin}/api/policies</code>
          </p>
        </Card>

        <Card title="Shared secret">
          <StatusLine
            on={secretRequired}
            text={
              secretRequired
                ? "A secret is required for writes (POST). Send it as a Bearer token."
                : "Dev mode — no secret set, all writes accepted."
            }
          />
          <p className="mt-3 text-[13px] text-muted">
            To require a secret: generate one, set{" "}
            <code className="font-mono text-foreground">INGEST_SECRET</code> in your
            environment (Vercel → Project → Settings → Environment Variables), then pass
            it via <code className="font-mono text-foreground">track(agent, {"{ secret }"})</code>.
            It is never shown here.
          </p>
        </Card>

        <Card title="Storage">
          <StatusLine
            on={supabaseConfigured}
            text={
              supabaseConfigured
                ? "Supabase (Postgres) — production store."
                : "Local file store — dev fallback (set SUPABASE_URL + key for Postgres)."
            }
          />
        </Card>

        <Card title="Quickstart">
          <pre className="overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-[11.5px] leading-relaxed">
            {snippet}
          </pre>
        </Card>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <h2 className="mb-2 text-[13px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function StatusLine({ on, text }: { on: boolean; text: string }) {
  return (
    <div className="flex items-center gap-2 text-[13px]">
      <span
        className={`h-2 w-2 rounded-full ${on ? "bg-verified" : "bg-blocked"}`}
      />
      <span>{text}</span>
    </div>
  );
}
