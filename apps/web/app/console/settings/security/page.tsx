import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import {
  PageHeader,
  ScaffoldContainer,
  ScaffoldSection,
  SettingsCard,
  StateRow,
  StatusDot,
  StatusChip,
} from "../ui";
import { RedactionSection } from "./redaction-section";

export const dynamic = "force-dynamic";

export default function SecurityPage() {
  const secretRequired = !!process.env.INGEST_SECRET;

  return (
    <ScaffoldContainer>
      <PageHeader
        title="Security"
        description="Who can write evidence, what gets stripped before it is stored, and the chain that proves none of it was altered."
      />

      <ScaffoldSection
        title="Access"
        description="How writes into this workspace are authenticated, and the integrity guarantee that holds regardless of these settings."
      >
        <SettingsCard mode="list">
          <StateRow
            mono={false}
            leading={<StatusDot tone={secretRequired ? "verified" : "muted"} />}
            name="API key on writes"
            meta={
              secretRequired
                ? "Required. Writes without a valid workspace key are rejected."
                : "Recommended. Add a workspace key to require authentication on every write."
            }
            trailing={
              <StatusChip tone={secretRequired ? "verified" : "neutral"} dot>
                {secretRequired ? "Enforced" : "Recommended"}
              </StatusChip>
            }
          />
          <StateRow
            mono={false}
            leading={<StatusDot tone="verified" />}
            name="Tamper-evident chain"
            meta="Every recorded action is sealed into a hash chain. This holds whatever these settings are."
            trailing={
              <Link
                href="/console/integrity"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-accent underline-offset-2 hover:underline"
              >
                Integrity <ArrowRight size={13} />
              </Link>
            }
          />
        </SettingsCard>
      </ScaffoldSection>

      <RedactionSection />
    </ScaffoldContainer>
  );
}
