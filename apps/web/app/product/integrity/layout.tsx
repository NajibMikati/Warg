import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Integrity · warg",
  description:
    "Proof nothing was altered. A per-session hash chain recomputed on every read, Ed25519 receipts, Merkle checkpoints, and a one-click evidence pack with an offline verify.mjs anyone can run without trusting warg.",
};

export default function IntegrityLayout({ children }: { children: React.ReactNode }) {
  return children;
}
