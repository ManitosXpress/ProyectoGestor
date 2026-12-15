"use server";

import { format } from "date-fns";
import type { ActionResult } from "@/lib/action-result";
import { NOT_AUTHENTICATED, dbErrorMessage, getAuthContext } from "@/lib/supabase/actions-helpers";
import { recurringSchema, type RecurringInput } from "@/lib/validators/finance";

/** Al editar no se cambia `start_on` (la serie ya empezó); cambiar frecuencia/intervalo reinicia la serie (trigger). */
export async function saveRecurringAction(input: RecurringInput, editingId?: string): Promise<ActionResult> {
  const parsed = recurringSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const v = parsed.data;
  const common = {
    name: v.name,
    type: v.type,
    amount: v.amount,
    account_id: v.accountId,
    category_id: v.categoryId,
    subcategory_id: v.subcategoryId,
    frequency: v.frequency,
    interval_count: v.intervalCount,
    end_on: v.endOn,
    auto_create: v.autoCreate,
    remind_days_before: v.remindDaysBefore,
    is_subscription: v.isSubscription,
    note: v.note && v.note.length > 0 ? v.note : null,
  };

  if (editingId) {
    const { error } = await supabase.from("recurring_payments").update(common).eq("id", editingId);
    if (error) return { error: dbErrorMessage(error) };
    return { message: "Pago recurrente actualizado" };
  }
  const { error } = await supabase
    .from("recurring_payments")
    .insert({ ...common, user_id: user.id, start_on: v.startOn, next_due_on: v.startOn });
  if (error) return { error: dbErrorMessage(error) };
  return { message: "Pago recurrente creado" };
}

export async function setRecurringActiveAction(id: string, active: boolean): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { error } = await supabase.from("recurring_payments").update({ is_active: active }).eq("id", id);
  if (error) return { error: dbErrorMessage(error) };
  return { message: active ? "Pago reactivado" : "Pago pausado" };
}

export async function deleteRecurringAction(id: string): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { error } = await supabase.from("recurring_payments").delete().eq("id", id);
  if (error) return { error: dbErrorMessage(error) };
  return { message: "Pago recurrente eliminado (las transacciones ya generadas se conservan)" };
}

export async function generateRecurringNowAction(): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { data, error } = await supabase.rpc("generate_recurring_transactions", { p_until: format(new Date(), "yyyy-MM-dd") });
  if (error) return { error: dbErrorMessage(error, "No se pudieron generar los pagos.") };
  const count = Number(data ?? 0);
  return { message: count > 0 ? `Se registraron ${count} transacciones` : "No hay pagos pendientes de generar" };
}
