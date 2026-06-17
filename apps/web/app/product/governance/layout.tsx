import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Governance — warg",
  description:
    "Judge every action before it runs. A first-match policy engine, trust tiers, and human approvals that block, hold, or allow agent actions, the same way at the gateway, the MCP proxy, and the SDK.",
};

export default function GovernanceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
