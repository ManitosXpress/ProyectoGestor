import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TransactionForm } from "@/components/features/transactions/transaction-form";
import { createClient } from "@/lib/supabase/server";
import type { Transaction } from "@/types/db";

export const metadata: Metadata = { title: "Editar transacción" };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditTransactionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const supabase = await createClient();
  const { data } = await supabase.from("transactions").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();

  const raw = data as Transaction;
  const transaction: Transaction = {
    ...raw,
    amount: Number(raw.amount),
    to_amount: raw.to_amount === null ? null : Number(raw.to_amount),
    amount_base: Number(raw.amount_base),
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Editar transacción</h1>
      <TransactionForm initial={transaction} />
    </div>
  );
}
