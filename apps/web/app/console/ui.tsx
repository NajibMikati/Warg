import styles from "./ui.module.css";

export type Status = "completed" | "failed" | "pending" | "blocked";

/** Status pill: completed=green, failed=red, pending=grey, blocked=amber. */
export function StatusPill({ status }: { status: Status }) {
  return (
    <span className={`${styles.pill} ${styles[`s_${status}`]}`}>
      <span className={styles.dot} />
      {status}
    </span>
  );
}

/** Integrity badge: Verified=green / Tampered=red / checking=grey. */
export function IntegrityBadge({ valid }: { valid: boolean | null }) {
  if (valid === null) {
    return <span className={`${styles.badge} ${styles.checking}`}>checking…</span>;
  }
  return valid ? (
    <span className={`${styles.badge} ${styles.verified}`}>
      <span className={styles.glyph}>✓</span> Verified
    </span>
  ) : (
    <span className={`${styles.badge} ${styles.tampered}`}>
      <span className={styles.glyph}>✗</span> Tampered
    </span>
  );
}
