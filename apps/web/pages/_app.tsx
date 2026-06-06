import type { AppProps } from "next/app";
// Nextra theme CSS — loaded ONLY for Pages-Router routes (the docs), so it never
// bleeds into the App-Router console (which loads Tailwind in app/layout.tsx).
import "nextra-theme-docs/style.css";
import "../styles/docs-overrides.css";

export default function DocsApp({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}
