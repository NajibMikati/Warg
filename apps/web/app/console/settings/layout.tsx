/*
 * Settings content frame — a calm, centered column (~760px). The tab sub-nav
 * lives in the console's secondary panel (left); this just centers each tab's
 * content so every route shares the same measure and rhythm.
 */
export default function SettingsContentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-6 px-6 py-10">
      {children}
    </div>
  );
}
