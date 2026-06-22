import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Integrations · warg",
  description:
    "Native connectors for the systems your agents act on, captured and reversible, plus the universal MCP connector for everything else. Every action flows through warg.",
};

export default function IntegrationsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
