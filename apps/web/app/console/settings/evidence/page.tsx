"use client";

/*
 * SETTINGS ▸ EVIDENCE BUNDLES, the settings home for the Article-12 evidence
 * export. Real: POST /api/export builds a verifiable zip (full sessions in chain
 * order, recomputed verification, decision + reversal logs, a signed manifest,
 * and a zero-dependency verify.mjs). This page describes the artifact and opens
 * the SAME ExportSheet used from Integrity + Activity, so there is one builder.
 */

import { useCallback, useEffect, useState } from "react";
import { ArrowSquareOut, DownloadSimple } from "@phosphor-icons/react";
import {
  PageHeader,
  ScaffoldContainer,
  ScaffoldSection,
  SettingsCard,
  StateRow,
  CardFooter,
  PrimaryButton,
} from "../ui";
import { ExportSheet } from "../../export-sheet";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";

const CONTENTS = [
  ["Sessions in chain order", "Every matching session, whole, in hash-chain order."],
  ["Recomputed verification", "Integrity recomputed from the events, never trusted from a flag."],
  ["Decision & reversal logs", "Approvals, denials, and every reversal warg executed or recorded."],
  ["Signed manifest + verify.mjs", "A signed manifest and a zero-dependency verifier you can run offline."],
];

export default function EvidenceBundlesPage() {
  const [agents, setAgents] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/agents?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { agents?: { agent_id: string }[] }) =>
        setAgents((d.agents ?? []).map((a) => a.agent_id)),
      )
      .catch(() => {});
  }, []);
  useEffect(load, [load]);

  return (
    <ScaffoldContainer>
      <PageHeader
        title="Evidence bundles"
        description="Export a tamper-evident record of what your agents did, verifiable independently, without warg."
      />

      <ScaffoldSection
        title="Export a bundle"
        description="Choose a date range and agents, and warg builds a signed zip. The bundle verifies on its own; warg never has to be trusted to check it."
      >
        <SettingsCard
          footer={
            <CardFooter helper="Read-only — exporting never alters recorded evidence.">
              <PrimaryButton onClick={() => setExporting(true)}>
                <DownloadSimple size={14} weight="bold" /> New export
              </PrimaryButton>
            </CardFooter>
          }
        >
          <p className="text-[13px] leading-relaxed text-muted">
            Unzip and run <code className="font-mono text-[12px]">node verify.mjs</code> — the bundle
            verifies offline, without warg.{" "}
            <a
              href="/docs/receipts-and-checkpoints"
              className="inline-flex items-center gap-1 font-medium text-accent underline-offset-2 hover:underline"
            >
              How verification works <ArrowSquareOut size={11} />
            </a>
          </p>
        </SettingsCard>
      </ScaffoldSection>

      <ScaffoldSection
        title="What's inside"
        description="Every bundle is self-contained and reproducible from the events alone."
      >
        <SettingsCard mode="list">
          {CONTENTS.map(([name, desc]) => (
            <StateRow key={name} mono={false} name={name} meta={desc} />
          ))}
        </SettingsCard>
      </ScaffoldSection>

      {exporting && <ExportSheet agents={agents} onClose={() => setExporting(false)} />}
    </ScaffoldContainer>
  );
}
