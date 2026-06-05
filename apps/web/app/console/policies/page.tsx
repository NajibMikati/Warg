"use client";

/*
 * POLICIES — list of active interception rules for the account, as a dense
 * table. Each rule blocks (or holds) a tool when a numeric input crosses a
 * threshold. Rules are defined via POST /api/policies (or seeded); this page
 * reads them so you can see exactly what is being enforced.
 */

import { useEffect, useState } from "react";
import styles from "./policies.module.css";

interface Policy {
  id: string;
  account_id: string;
  action_type: string;
  field: string;
  operator: string;
  threshold: number;
  mode: "block" | "require_approval";
  enabled: boolean;
}

const ACCOUNT = "default";

export default function PoliciesPage() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/policies?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setPolicies(d.policies ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>Policies</h1>
          <span className={styles.subtitle}>
            Synchronous interception rules — checked before a tool runs
          </span>
        </div>
        <span className={styles.count}>
          {policies.length} rule{policies.length === 1 ? "" : "s"}
        </span>
      </header>

      <div className={styles.tableWrap}>
        <div className={styles.tableHead}>
          <span>Action</span>
          <span>Condition</span>
          <span>Mode</span>
          <span>Enabled</span>
          <span>Account</span>
        </div>
        <div className={styles.rows}>
          {loading ? (
            <div className={styles.empty}>Loading…</div>
          ) : policies.length === 0 ? (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>No policies yet</p>
              <p className={styles.emptyHint}>
                Create one with a POST to <code className="mono">/api/policies</code>:
              </p>
              <pre className={`${styles.snippet} mono`}>{POST_EXAMPLE}</pre>
            </div>
          ) : (
            policies.map((p) => (
              <div key={p.id} className={styles.row}>
                <span className={styles.actionTag}>{p.action_type}</span>
                <span className={`${styles.cond} mono`}>
                  {p.field} {p.operator} {p.threshold}
                </span>
                <span>
                  <span
                    className={`${styles.mode} ${
                      p.mode === "block" ? styles.modeBlock : styles.modeHold
                    }`}
                  >
                    {p.mode === "block" ? "block" : "require approval"}
                  </span>
                </span>
                <span className={styles.enabled}>
                  <span
                    className={`${styles.enDot} ${p.enabled ? styles.on : styles.off}`}
                  />
                  {p.enabled ? "enabled" : "disabled"}
                </span>
                <span className={`${styles.account} mono`}>{p.account_id}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {policies.length > 0 && (
        <div className={styles.footer}>
          <span className={styles.footerLabel}>Add a rule via API</span>
          <pre className={`${styles.snippet} mono`}>{POST_EXAMPLE}</pre>
        </div>
      )}
    </div>
  );
}

const POST_EXAMPLE = `curl -X POST $ACCOUNTABILITY_API_URL/../policies \\
  -H 'authorization: Bearer $INGEST_SECRET' \\
  -H 'content-type: application/json' \\
  -d '{"action_type":"issue_refund","field":"amount_usd",
       "operator":">","threshold":4000,"mode":"block"}'`;
