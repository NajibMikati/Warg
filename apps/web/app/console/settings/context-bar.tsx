"use client";

import { usePathname } from "next/navigation";

/*
 * The 48px settings toolbar persists above the scroll area and names the CURRENT
 * section (not a generic "Settings"), so orientation and the title stay put as
 * you scroll any tab. Longest-prefix match keeps subroutes (e.g. security/*) on
 * the right label.
 */
const SECTIONS: { prefix: string; label: string; exact?: boolean }[] = [
  { prefix: "/console/settings/appearance", label: "Appearance" },
  { prefix: "/console/settings/agents", label: "AI & Agents" },
  { prefix: "/console/settings/connectors", label: "Outbound connectors" },
  { prefix: "/console/settings/connect", label: "Connect agents" },
  { prefix: "/console/settings/keys", label: "API keys" },
  { prefix: "/console/settings/security", label: "Security" },
  { prefix: "/console/settings/members", label: "Members" },
  { prefix: "/console/settings/billing", label: "Billing" },
  { prefix: "/console/settings", label: "General", exact: true },
];

function sectionFor(pathname: string): string {
  for (const s of SECTIONS) {
    if (s.exact ? pathname === s.prefix : pathname === s.prefix || pathname.startsWith(`${s.prefix}/`)) {
      return s.label;
    }
  }
  return "Settings";
}

export function SettingsContextBar() {
  const pathname = usePathname() ?? "/console/settings";
  return <span className="text-[13px] font-medium text-foreground">{sectionFor(pathname)}</span>;
}
