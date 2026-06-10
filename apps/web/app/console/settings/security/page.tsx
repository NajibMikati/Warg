import { ShieldCheck, ShieldWarning } from "@phosphor-icons/react/dist/ssr";
import { Section, Row, Divider, Switch } from "../ui";
import { IntegritySection } from "./integrity-section";

export const dynamic = "force-dynamic";

export default function SecurityPage() {
  const secretRequired = !!process.env.INGEST_SECRET;

  return (
    <>
    <Section title="Security" description="Control who can send evidence to your workspace.">
      <div className="flex items-start gap-3 rounded-md border border-border bg-background p-3">
        {secretRequired ? (
          <ShieldCheck size={18} weight="fill" className="mt-0.5 shrink-0 text-verified" />
        ) : (
          <ShieldWarning size={18} weight="fill" className="mt-0.5 shrink-0 text-blocked" />
        )}
        <div className="min-w-0">
          <p className="text-[13px] font-medium">
            {secretRequired ? "API key required" : "API key recommended"}
          </p>
          <p className="mt-0.5 text-[12.5px] text-muted">
            {secretRequired
              ? "Agents must present a workspace API key to send evidence."
              : "Your workspace accepts evidence sent with a valid API key. Keys are scoped to this account and isolate your data from every other workspace."}
          </p>
        </div>
      </div>

      <Divider />

      <Row label="Require an API key for all writes">
        <div className="flex flex-col items-end gap-1">
          <Switch checked={secretRequired} disabled />
          <span className="text-[11.5px] text-muted">Managed by your workspace owner</span>
        </div>
      </Row>

      <p className="mt-1 text-[12px] text-muted">
        Every action is sealed with a tamper-evident hash chain and verified on ingest.
        Evidence can be proven authentic regardless of key settings.
      </p>
    </Section>
      <IntegritySection />
    </>
  );
}
