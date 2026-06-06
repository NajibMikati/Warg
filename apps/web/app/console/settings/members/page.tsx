import { Users } from "@phosphor-icons/react";
import { ComingSoon } from "../ui";

export default function MembersPage() {
  return (
    <ComingSoon
      title="Members"
      description="Invite teammates and manage roles for this workspace."
      icon={<Users size={20} />}
    />
  );
}
