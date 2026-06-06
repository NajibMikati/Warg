/*
 * Settings frame — the rail's Settings area renders its sub-nav in the Level-2
 * panel, so here we just ground the content: a 48px toolbar label over a
 * scrollable, centered column on the base surface (DESIGN.md §5).
 */
export default function SettingsContentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center border-b border-border bg-surface px-6">
        <span className="text-[13px] font-medium text-foreground">Settings</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex w-full max-w-[760px] flex-col gap-6 px-6 py-8">
          {children}
        </div>
      </div>
    </div>
  );
}
