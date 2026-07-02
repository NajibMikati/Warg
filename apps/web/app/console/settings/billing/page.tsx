import {
  PageHeader,
  ScaffoldContainer,
  ScaffoldSection,
  SettingsCard,
  StateRow,
  StatusChip,
} from "../ui";

export const dynamic = "force-dynamic";

/*
 * SETTINGS ▸ BILLING, table-led (the spec's dense-matrix page). Plans, usage,
 * and invoices have no billing backend wired yet, so the page leads with the
 * real STRUCTURE (a plan row, a usage table, an invoices table) and is honest
 * that metering is not on yet, never fabricated numbers.
 */
export default function BillingPage() {
  return (
    <ScaffoldContainer>
      <PageHeader
        title="Billing"
        description="Your plan, what you've used this period, and your invoices."
      />

      <ScaffoldSection
        title="Plan"
        description="The plan this workspace is on. Metered billing is not enabled yet, the console is open during the developer preview."
      >
        <SettingsCard mode="list">
          <StateRow
            mono={false}
            name="Current plan"
            meta="Developer preview, full console, no metering."
            trailing={<StatusChip tone="accent">Preview</StatusChip>}
          />
        </SettingsCard>
      </ScaffoldSection>

      <ScaffoldSection
        title="Usage this period"
        description="What this workspace has recorded and governed. Metered usage appears here once billing is enabled."
      >
        <UsageTable />
      </ScaffoldSection>

      <ScaffoldSection
        title="Invoices"
        description="Receipts for each billing period, with a link to the PDF."
      >
        <InvoicesTable />
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}

/* A dense usage matrix. Metric rows are real categories; values read em-dash
 * until metering is enabled, so the table is honest rather than fabricated. */
function UsageTable() {
  const metrics = ["Events recorded", "Governed requests", "Reversals executed", "Evidence exported"];
  return (
    <div className="overflow-hidden rounded-surface border border-border bg-card">
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-border/70 text-[11px] font-medium uppercase tracking-wider text-faint">
            <th className="px-4 py-2.5 font-medium">Metric</th>
            <th className="px-4 py-2.5 text-right font-medium">This period</th>
            <th className="px-4 py-2.5 text-right font-medium">Included</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {metrics.map((m) => (
            <tr key={m} className="text-[13px]">
              <td className="px-4 py-3 font-medium text-foreground">{m}</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums text-muted">·</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums text-muted">Unlimited</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="border-t border-border/70 px-4 py-2.5 text-[11px] text-faint">
        Metering is off during the developer preview.
      </div>
    </div>
  );
}

function InvoicesTable() {
  return (
    <div className="overflow-hidden rounded-surface border border-border bg-card">
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-border/70 text-[11px] font-medium uppercase tracking-wider text-faint">
            <th className="px-4 py-2.5 font-medium">Date</th>
            <th className="px-4 py-2.5 font-medium">Amount</th>
            <th className="px-4 py-2.5 font-medium">Status</th>
            <th className="px-4 py-2.5 text-right font-medium">Invoice</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={4} className="px-4 py-10 text-center text-[13px] text-muted">
              No invoices yet. They appear here once billing is enabled.
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
