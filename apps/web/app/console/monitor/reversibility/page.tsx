import { redirect } from "next/navigation";

/** Reversibility is now its own top-level area. Preserve old deep links. */
export default function MonitorReversibilityRedirect() {
  redirect("/console/reversibility");
}
