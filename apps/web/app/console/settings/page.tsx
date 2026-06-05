/*
 * SETTINGS — shows the live ingest endpoint and how to wire an agent to it.
 * Server component: reads request host + (booleans only of) server env. It never
 * exposes secret values — only whether a secret gate is configured.
 */

import { headers } from "next/headers";
import { CopyField } from "./copy";
import styles from "./settings.module.css";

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
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Settings</h1>
        <span className={styles.subtitle}>Connect your agents to this backend</span>
      </header>

      <div className={styles.body}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Ingest endpoint</h2>
          <p className={styles.cardText}>
            Point the SDK here (or set <code className="mono">ACCOUNTABILITY_API_URL</code>).
          </p>
          <CopyField value={endpoint} />
          <p className={styles.cardText}>
            Policies endpoint: <code className="mono">{origin}/api/policies</code>
          </p>
        </section>

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Shared secret</h2>
          <div className={styles.statusRow}>
            <span
              className={`${styles.statusDot} ${secretRequired ? styles.on : styles.warn}`}
            />
            <span>
              {secretRequired
                ? "A secret is required for writes (POST). Send it as a Bearer token."
                : "Dev mode — no secret set, all writes accepted."}
            </span>
          </div>
          <p className={styles.cardText}>
            To require a secret: generate one, set <code className="mono">INGEST_SECRET</code> in
            your environment (Vercel → Project → Settings → Environment Variables),
            then pass it via <code className="mono">track(agent, {"{ secret }"})</code>.
            Get/rotate it from your Vercel env vars — it is never shown here.
          </p>
        </section>

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Storage</h2>
          <div className={styles.statusRow}>
            <span
              className={`${styles.statusDot} ${supabaseConfigured ? styles.on : styles.warn}`}
            />
            <span>
              {supabaseConfigured
                ? "Supabase (Postgres) — production store."
                : "Local file store — dev fallback (set SUPABASE_URL + key for Postgres)."}
            </span>
          </div>
        </section>

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Quickstart</h2>
          <pre className={`${styles.snippet} mono`}>{snippet}</pre>
        </section>
      </div>
    </div>
  );
}
