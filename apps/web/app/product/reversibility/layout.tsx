import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Reversibility — warg",
  description:
    "Undo that acts on real systems. warg classifies every action, builds the causal cone, and runs the exact inverse through the first matching executor, stopping at any pivot and recording each reversal on the hash chain.",
};

export default function ReversibilityLayout({ children }: { children: React.ReactNode }) {
  return children;
}
