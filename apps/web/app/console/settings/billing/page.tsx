import { CreditCard } from "@phosphor-icons/react/dist/ssr";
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
