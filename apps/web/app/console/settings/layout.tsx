/*
 * Settings frame, the Settings sidebar (Level 1) carries the nav, so the canvas
 * is just a scroll container. Each page owns its title via PageHeader, so there
 * is no separate top toolbar naming the section (Linear's settings model).
 */
export default function SettingsContentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="h-full overflow-auto">{children}</div>;
}
