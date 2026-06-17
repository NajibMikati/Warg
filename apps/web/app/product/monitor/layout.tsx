import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Monitor — warg",
  description:
    "A live, tamper-evident feed of every agent action. Timestamp, agent, tool call, cost, and outcome, hash-chained into evidence you can verify and replay.",
};

export default function MonitorLayout({ children }: { children: React.ReactNode }) {
  return children;
}
