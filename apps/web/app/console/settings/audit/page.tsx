import Link from "next/link";
import { ArrowRight, ListMagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import { PageHeader, ScaffoldContainer, ScaffoldSection, SettingsCard, StateRow } from "../ui";

export const dynamic = "force-dynamic";

/*
 * SETTINGS ▸ AUDIT LOG, a dedicated settings audit trail (who changed what in
 * settings) is not recorded yet, so this page is honest about that and points to
 * the trails that ARE real: the agent activity stream and the tamper-evident
 * integrity chain. No fabricated entries.
 */
export default function AuditLogPage() {
  return (
    <ScaffoldContainer>
      <PageHeader
        title="Audit log"
        description="A record of changes to this workspace. A dedicated settings audit trail is on the way; the trails below are live today."
      />

      <ScaffoldSection
        title="Settings changes"
        description="Who changed workspace settings, and when. This trail is not recorded yet, it arrives with the Members + roles pass so each change can be attributed to a person."
      >
        <div className="rounded-xl border border-border bg-card">
          <div className="flex flex-col items-center gap-2.5 px-6 py-12 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-border text-faint">
              <ListMagnifyingGlass size={20} />
            </span>
            <p className="text-[13px] font-medium text-foreground">Coming soon</p>
            <p className="max-w-sm text-pretty text-[12.5px] leading-relaxed text-muted">
              Settings changes will be attributed and listed here once members and roles land.
            </p>
          </div>
        </div>
      </ScaffoldSection>

      <ScaffoldSection
        title="Live trails"
        description="The records that already exist and cannot be altered after the fact."
      >
        <SettingsCard mode="list">
          <StateRow
            mono={false}
            name="Agent activity"
            meta="Every action your agents take, as it happens, gated, recorded, reversible."
            trailing={
              <Link
                href="/console/monitor"
                className="inline-flex items-center gap-1 text-[13px] font-medium text-accent underline-offset-2 hover:underline"
              >
                Activity <ArrowRight size={13} />
              </Link>
            }
          />
          <StateRow
            mono={false}
            name="Integrity chain"
            meta="The tamper-evident hash chain that proves no recorded evidence was changed."
            trailing={
              <Link
                href="/console/integrity"
                className="inline-flex items-center gap-1 text-[13px] font-medium text-accent underline-offset-2 hover:underline"
              >
                Integrity <ArrowRight size={13} />
              </Link>
            }
          />
        </SettingsCard>
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}
