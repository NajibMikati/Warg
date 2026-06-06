import { CreditCard } from "lucide-react";
import { ComingSoon } from "../ui";

export default function BillingPage() {
  return (
    <ComingSoon
      title="Billing"
      description="Plans, usage, and invoices for this workspace."
      icon={<CreditCard className="h-5 w-5" strokeWidth={1.75} />}
    />
  );
}
