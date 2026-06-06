import { CreditCard } from "@phosphor-icons/react";
import { ComingSoon } from "../ui";

export default function BillingPage() {
  return (
    <ComingSoon
      title="Billing"
      description="Plans, usage, and invoices for this workspace."
      icon={<CreditCard size={20} />}
    />
  );
}
