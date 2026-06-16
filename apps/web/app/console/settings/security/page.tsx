import { PageHeader, ScaffoldContainer, ScaffoldSection, SettingsCard, Row, Divider, Switch, StatusChip } from "../ui";
import { IntegritySection } from "./integrity-section";
import { RedactionSection } from "./redaction-section";

export const dynamic = "force-dynamic";

export default function SecurityPage() {
  const secretRequired = !!process.env.INGEST_SECRET;

  return (
    <ScaffoldContainer>
      <PageHeader
        title="Security"
        description="Control who can send evidence to your workspace. Every action is sealed with a tamper-evident hash chain regardless of these settings."
      />

      <ScaffoldSection title="Access" description="Who can write evidence to this workspace and how those writes are authenticated.">
        <SettingsCard>
          <Row label="Evidence writes">
            <StatusChip tone={secretRequired ? "verified" : "neutral"} dot>
              {secretRequired ? "API key required" : "API key recommended"}
            </StatusChip>
          </Row>
          <Divider />
          <Row label="Require an API key for all writes">
            <div className="flex flex-col items-end gap-1">
              <Switch checked={secretRequired} disabled label="Require an API key for all writes" />
              <span className="text-[11.5px] text-muted">Managed by your workspace owner</span>
            </div>
          </Row>
        </SettingsCard>
      </ScaffoldSection>

      <RedactionSection />

      <IntegritySection />
    </ScaffoldContainer>
  );
}
