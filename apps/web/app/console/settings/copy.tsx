"use client";

import { useState } from "react";
import styles from "./settings.module.css";

/** A read-only value with a copy button. */
export function CopyField({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={styles.copyField}>
      <code className={`${styles.copyValue} mono`}>{value}</code>
      <button
        className={styles.copyBtn}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          } catch {
            /* clipboard unavailable */
          }
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
