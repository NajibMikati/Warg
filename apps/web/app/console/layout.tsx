"use client";

/*
 * Console shell — a persistent, collapsible left sidebar (Supabase-dashboard
 * style) wrapping the Events / Policies / Settings pages.
 */

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./layout.module.css";

const NAV = [
  { href: "/console", label: "Events", icon: FeedIcon, exact: true },
  { href: "/console/policies", label: "Policies", icon: ShieldIcon },
  { href: "/console/settings", label: "Settings", icon: GearIcon },
];

export default function ConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();

  return (
    <div className={`${styles.shell} ${collapsed ? styles.collapsed : ""}`}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden />
          {!collapsed && (
            <div className={styles.brandText}>
              <span className={styles.brandName}>Ledger</span>
              <span className={styles.brandSub}>accountability</span>
            </div>
          )}
        </div>

        <nav className={styles.nav}>
          {NAV.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.navItem} ${active ? styles.navActive : ""}`}
                title={item.label}
              >
                <Icon />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <button
          className={styles.collapseBtn}
          onClick={() => setCollapsed((c) => !c)}
          title={collapsed ? "Expand" : "Collapse"}
          aria-label="Toggle sidebar"
        >
          <ChevronIcon flipped={collapsed} />
          {!collapsed && <span>Collapse</span>}
        </button>
      </aside>

      <main className={styles.main}>{children}</main>
    </div>
  );
}

/* ── Minimal inline icons (no dependency) ── */
function FeedIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <rect x="2" y="3" width="12" height="2.2" rx="1" fill="currentColor" />
      <rect x="2" y="6.9" width="12" height="2.2" rx="1" fill="currentColor" opacity="0.7" />
      <rect x="2" y="10.8" width="12" height="2.2" rx="1" fill="currentColor" opacity="0.45" />
    </svg>
  );
}
function ShieldIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M8 1.5l5 1.8v4.1c0 3-2.1 5.2-5 6.6-2.9-1.4-5-3.6-5-6.6V3.3L8 1.5z"
        stroke="currentColor"
        strokeWidth="1.3"
        fill="none"
      />
      <path d="M5.7 8l1.7 1.7L10.5 6" stroke="currentColor" strokeWidth="1.3" fill="none" />
    </svg>
  );
}
function GearIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="2.1" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M8 1.6v1.6M8 12.8v1.6M14.4 8h-1.6M3.2 8H1.6M12.5 3.5l-1.1 1.1M4.6 11.4l-1.1 1.1M12.5 12.5l-1.1-1.1M4.6 4.6L3.5 3.5"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </svg>
  );
}
function ChevronIcon({ flipped }: { flipped: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
      style={{ transform: flipped ? "rotate(180deg)" : undefined }}
    >
      <path d="M10 4l-4 4 4 4" stroke="currentColor" strokeWidth="1.4" fill="none" />
    </svg>
  );
}
