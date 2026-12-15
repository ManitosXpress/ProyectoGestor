import type { Metadata } from "next";
import { TransactionForm } from "@/components/features/transactions/transaction-form";

export const metadata: Metadata = { title: "Nueva transacción" };

export default function NewTransactionPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Nueva transacción</h1>
      <TransactionForm />
    </div>
  );
}
