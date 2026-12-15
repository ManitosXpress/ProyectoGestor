"use server";

import type { ActionResult } from "@/lib/action-result";
import { NOT_AUTHENTICATED, dbErrorMessage, getAuthContext } from "@/lib/supabase/actions-helpers";
import { transactionSchema, type TransactionInput } from "@/lib/validators/finance";

export interface SaveTransactionResult extends ActionResult {
  id?: string;
}

/** Crea (sin `id`) o actualiza (con `id`) una transacción. Moneda, tipo de cambio y saldos los resuelve la base de datos. */
export async function saveTransactionAction(input: TransactionInput, editingId?: string): Promise<SaveTransactionResult> {
  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const v = parsed.data;
  if (v.receiptPath && !v.receiptPath.startsWith(`${user.id}/`)) return { error: "Ruta de recibo inválida." };

  const isTransfer = v.type === "transfer";
  const row = {
    type: v.type,
    amount: v.amount,
    account_id: v.accountId,
    to_account_id: isTransfer ? v.toAccountId : null,
    to_amount: isTransfer ? v.toAmount : null,
    category_id: isTransfer ? null : v.categoryId,
    subcategory_id: isTransfer ? null : v.subcategoryId,
    occurred_on: v.occurredOn,
    note: v.note && v.note.length > 0 ? v.note : null,
    tags: [...new Set(v.tags)],
    receipt_path: v.receiptPath,
  };

  if (editingId) {
    const { error } = await supabase.from("transactions").update(row).eq("id", editingId);
    if (error) return { error: dbErrorMessage(error) };
    return { message: "Transacción actualizada", id: editingId };
  }

  const { data, error } = await supabase
    .from("transactions")
    .insert({ ...row, ...(v.id ? { id: v.id } : {}), user_id: user.id })
    .select("id")
    .single();
  if (error) return { error: dbErrorMessage(error) };
  return { message: "Transacción guardada", id: (data as { id: string }).id };
}

export async function deleteTransactionAction(id: string): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const { data: existing } = await supabase.from("transactions").select("receipt_path").eq("id", id).maybeSingle();
  const receiptPath = (existing as { receipt_path: string | null } | null)?.receipt_path ?? null;

  const { error } = await supabase.from("transactions").delete().eq("id", id);
  if (error) return { error: dbErrorMessage(error, "No se pudo eliminar la transacción.") };

  if (receiptPath) await supabase.storage.from("receipts").remove([receiptPath]);
  return { message: "Transacción eliminada" };
}
