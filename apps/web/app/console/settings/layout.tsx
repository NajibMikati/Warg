import { SettingsContextBar } from "./context-bar";

/*
 * Settings frame — the rail's Settings area renders its sub-nav in the Level-2
 * panel, so here we just ground the content: a 48px toolbar that names the
 * current section and persists above a scrollable column (DESIGN.md §5).
 */
export default function SettingsContentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center border-b border-border bg-surface px-4">
        <SettingsContextBar />
      </div>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </div>
  );
}
