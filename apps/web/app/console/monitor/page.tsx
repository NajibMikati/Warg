import { redirect } from "next/navigation";

/* Monitor area index → its first child (Events). */
export default function MonitorIndex() {
  redirect("/console/monitor/events");
}
