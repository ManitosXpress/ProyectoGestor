import type { Metadata } from "next";
import { TransactionsView } from "@/components/features/transactions/transactions-view";

export const metadata: Metadata = { title: "Transacciones" };

export default function TransactionsPage() {
  return <TransactionsView />;
}
