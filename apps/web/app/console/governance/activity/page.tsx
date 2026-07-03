import { redirect } from "next/navigation";

/* Rule activity merged into Rules as a toolbar tab; this old route stays only
 * to catch bookmarks and stale links. */
export default function LegacyRuleActivityRedirect() {
  redirect("/console/governance/rules/activity");
}
