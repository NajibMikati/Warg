import { CollapseButton } from "@/components/sidebar-state";

/*
 * Settings frame — grounded like every other screen: a 40px toolbar (collapse
 * control + label) over a scrollable, centered ~760px column on the base surface.
 * No content floating in a void (DESIGN.md §5).
 */
export default function SettingsContentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-surface px-2">
        <CollapseButton />
        <span className="h-4 w-px bg-border" />
        <span className="text-[12.5px] font-medium text-foreground">Settings</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex w-full max-w-[760px] flex-col gap-6 px-6 py-8">
          {children}
        </div>
      </div>
    </div>
  );
}
