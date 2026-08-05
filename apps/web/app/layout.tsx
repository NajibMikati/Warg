import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

/* Geist Sans + Geist Mono — the one family pair (PRIMITIVES §"warg surfaces":
 * mono = Geist Mono, code only). Drawn for product UI; holds at the console's
 * 12–14px sizes. Served locally via the `geist` package (self-hosted, no
 * Google Fonts round-trip; Next 14's google loader doesn't carry Geist). */
const sans = GeistSans;
const mono = GeistMono;

export const metadata: Metadata = {
  title: "Warg · AI Agent Accountability",
  description:
    "Tamper-evident, verifiable evidence of every action your autonomous agents take.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // geist/font exposes --font-geist-sans/--font-geist-mono; globals.css
    // bridges those onto the app's --font-sans/--font-mono tokens.
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${mono.variable}`}>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
