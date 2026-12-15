"use server";

import type { ActionResult } from "@/lib/action-result";
import { NOT_AUTHENTICATED, dbErrorMessage, getAuthContext } from "@/lib/supabase/actions-helpers";
import { debtPaymentSchema, debtSchema, type DebtInput, type DebtPaymentInput } from "@/lib/validators/finance";

const clean = (v: string | null) => (v && v.length > 0 ? v : null);

/** La moneda de una deuda no cambia tras crearla (sus pagos están en esa moneda). */
export async function saveDebtAction(input: DebtInput, editingId?: string): Promise<ActionResult> {
  const parsed = debtSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const v = parsed.data;
  const common = {
    direction: v.direction,
    counterparty: v.counterparty,
    description: clean(v.description),
    principal: v.principal,
    interest_rate: v.interestRate,
    min_payment: v.minPayment,
    started_on: v.startedOn,
    due_on: v.dueOn,
    note: clean(v.note),
  };

  if (editingId) {
    const { error } = await supabase.from("debts").update(common).eq("id", editingId);
    if (error) return { error: dbErrorMessage(error) };
    return { message: "Deuda actualizada" };
  }
  const { error } = await supabase.from("debts").insert({ ...common, user_id: user.id, currency: v.currency });
  if (error) return { error: dbErrorMessage(error) };
  return { message: "Deuda registrada" };
}

export async function deleteDebtAction(id: string): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { error } = await supabase.from("debts").delete().eq("id", id);
  if (error) return { error: dbErrorMessage(error) };
  return { message: "Deuda eliminada (las transacciones asociadas se conservan)" };
}

/**
 * Registra un pago parcial. Si se elige una cuenta (de la misma moneda), también crea la transacción
 * (egreso si debes, ingreso si te pagan) y la vincula al pago para que el saldo de la cuenta se actualice.
 */
export async function addDebtPaymentAction(input: DebtPaymentInput): Promise<ActionResult> {
  const parsed = debtPaymentSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const v = parsed.data;

  const { data: debtRow } = await supabase.from("debts").select("direction, counterparty, currency, remaining").eq("id", v.debtId).maybeSingle();
  const debt = debtRow as { direction: "owe" | "owed"; counterparty: string; currency: string; remaining: number } | null;
  if (!debt) return { error: "No se encontró la deuda." };
  if (v.amount > Number(debt.remaining) + 0.005) return { error: "El pago supera el saldo pendiente." };

  let transactionId: string | null = null;
  if (v.accountId) {
    const { data: acc } = await supabase.from("accounts").select("currency").eq("id", v.accountId).maybeSingle();
    if ((acc as { currency: string } | null)?.currency !== debt.currency) {
      return { error: `La cuenta debe estar en ${debt.currency}, la misma moneda de la deuda.` };
    }
    const { data: tx, error: txError } = await supabase
      .from("transactions")
      .insert({
        user_id: user.id,
        type: debt.direction === "owe" ? "expense" : "income",
        amount: v.amount,
        account_id: v.accountId,
        occurred_on: v.paidOn,
        note: debt.direction === "owe" ? `Pago de deuda: ${debt.counterparty}` : `Cobro de deuda: ${debt.counterparty}`,
        tags: ["deuda"],
      })
      .select("id")
      .single();
    if (txError) return { error: dbErrorMessage(txError) };
    transactionId = (tx as { id: string }).id;
  }

  const { error } = await supabase.from("debt_payments").insert({
    user_id: user.id,
    debt_id: v.debtId,
    amount: v.amount,
    paid_on: v.paidOn,
    note: clean(v.note),
    account_id: v.accountId,
    transaction_id: transactionId,
  });
  if (error) {
    if (transactionId) await supabase.from("transactions").delete().eq("id", transactionId); // rollback manual
    return { error: dbErrorMessage(error) };
  }
  return { message: debt.direction === "owe" ? "Pago registrado" : "Cobro registrado" };
}

export async function deleteDebtPaymentAction(id: string): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { data } = await supabase.from("debt_payments").select("transaction_id").eq("id", id).maybeSingle();
  const transactionId = (data as { transaction_id: string | null } | null)?.transaction_id ?? null;

  const { error } = await supabase.from("debt_payments").delete().eq("id", id);
  if (error) return { error: dbErrorMessage(error) };
  if (transactionId) await supabase.from("transactions").delete().eq("id", transactionId); // revierte el saldo de la cuenta
  return { message: "Pago eliminado" };
}
