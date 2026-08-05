import { notFound } from "next/navigation";

/*
 * /scratch is the design playground (primitives under iteration). It exists
 * for local development only — shipping scratch sheets on the product domain
 * would be publishing our sketchbook. 404 in production.
 */
export default function ScratchLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return <>{children}</>;
}
