import { Users } from "lucide-react";
import { ComingSoon } from "../ui";

export default function MembersPage() {
  return (
    <ComingSoon
      title="Members"
      description="Invite teammates and manage roles for this workspace."
      icon={<Users className="h-5 w-5" strokeWidth={1.75} />}
    />
  );
}
