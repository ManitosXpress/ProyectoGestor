import type { Metadata } from "next";
import { AccountsView } from "@/components/features/accounts/accounts-view";

export const metadata: Metadata = { title: "Cuentas" };

export default function AccountsPage() {
  return <AccountsView />;
}
